"""Bitcoin Price Predictor - Flask web app. Run: python app.py -> http://127.0.0.1:5000"""
import json
import threading

import joblib
import numpy as np
import pandas as pd
from flask import Flask, jsonify, render_template, request

from train_model import make_features, LAGS, MA_WINDOWS, VOL_WINDOWS

app = Flask(__name__)

with open("model_info.json", encoding="utf-8") as fp:
    info = json.load(fp)
FEATURES = info["features"]
DEFAULT_MODEL = info["default_model"]
# The three selectable models: Random Forest (default), Ridge Regression, Linear Regression
MODELS = {key: joblib.load(f"models/{key}.pkl") for key in info["models"]}
RESID_STD = {key: m["resid_std"] for key, m in info["models"].items()}

daily = pd.read_csv("daily_data.csv", index_col=0, parse_dates=True)
close = daily["Close"]
ONE_DAY = pd.Timedelta(days=1)
FIRST_DATE = close.index.min() + 91 * ONE_DAY  # need 90 days of history for features
LAST_DATE = close.index.max()
MAX_HORIZON = 365
DEFAULT_HORIZON = 90  # the forecast shown before anything is chosen
N_SIMS = 100
MAX_SAMPLE_POINTS = 120  # simulated paths are thinned to about this many points for drawing
WINDOW = 91  # closes needed to build one feature row
# Shock size for simulations: last year's daily log-return volatility (early-era Bitcoin
# was far more volatile, so the all-history residual std would exaggerate the spread)
RECENT_VOL = float(np.log(close).diff().iloc[-365:].std())


def fmt(ts):
    return ts.strftime("%Y-%m-%d")


# ---------------------------------------------------------------- Prediction
def predictor(model):
    """model.predict for small batches. A Random Forest is evaluated tree by tree, which returns
    exactly the same numbers as scikit-learn's wrapper about 40x faster at this batch size."""
    trees = [t.tree_ for t in getattr(model, "estimators_", [])]
    if not trees:
        return model.predict

    def predict(X):
        rows, total = X.to_numpy(dtype=np.float32), np.zeros(len(X))
        for tree in trees:
            total += tree.predict(rows)[:, 0]
        return total / len(trees)
    return predict


PREDICT = {key: predictor(model) for key, model in MODELS.items()}


def predict_next(key, history: pd.Series) -> dict:
    """Predict the close for the day after the last day in `history`, with the working shown."""
    feats = make_features(history.iloc[-120:]).iloc[[-1]][FEATURES]
    ret = float(PREDICT[key](feats)[0])  # predicted log return
    last = float(history.iloc[-1])
    return {"from_date": fmt(history.index[-1]), "from_close": last, "features": feats.iloc[0].to_dict(),
            "log_return": ret, "price": last * float(np.exp(ret))}


def batch_features(paths: np.ndarray) -> pd.DataFrame:
    """Same features as make_features(), for the last day of many price paths at once.
    paths: (n_paths, >= WINDOW) array of closes."""
    p = paths[:, -WINDOW:]
    r = np.diff(np.log(p), axis=1)
    f = {}
    for lag in LAGS:
        f[f"Ret_Lag_{lag}"] = r[:, -lag]
    for w in MA_WINDOWS:
        f[f"Close_to_MA_{w}"] = p[:, -1] / p[:, -w:].mean(axis=1) - 1
    for w in VOL_WINDOWS:
        f[f"Vol_{w}"] = r[:, -w:].std(axis=1, ddof=1)
    f["Mom_30"] = np.log(p[:, -1] / p[:, -31])
    return pd.DataFrame(f)[FEATURES]


class Simulation:
    """Monte Carlo forecast for one model: at each step the model predicts the expected return for
    every path, then a random shock drawn from a fat-tailed Student-t (df=4) scaled to recent
    daily volatility is added.

    With a fixed seed, a 30-day forecast is the first 30 days of a 365-day one. So the paths are
    kept and only extended when a later date is asked for; earlier dates are answered at once."""

    def __init__(self, key, seed=7):
        self.predict = PREDICT[key]
        self.rng = np.random.default_rng(seed)
        self.recent = np.tile(close.values[-WINDOW:], (N_SIMS, 1))
        self.days = []  # one array of N_SIMS simulated closes per day
        self.lock = threading.Lock()

    def paths(self, horizon: int) -> np.ndarray:
        """(N_SIMS, horizon) simulated closes."""
        scale = RECENT_VOL / np.sqrt(2.0)  # t(4) has variance 2
        with self.lock:
            while len(self.days) < horizon:
                mu = self.predict(batch_features(self.recent))
                shock = self.rng.standard_t(4, N_SIMS) * scale
                nxt = self.recent[:, -1] * np.exp(mu + shock)
                self.recent = np.column_stack([self.recent[:, 1:], nxt])
                self.days.append(nxt)
            return np.column_stack(self.days[:horizon])


SIMULATIONS = {key: Simulation(key) for key in MODELS}


def series(s: pd.Series):
    return {"dates": [fmt(d) for d in s.index], "prices": s.round(2).tolist()}


def make_prediction(key: str, when: str) -> dict:
    """The answer for one model and one date. Raises ValueError with a readable message."""
    if key not in MODELS:
        raise ValueError("Unknown model. Choose Random Forest, Ridge Regression or Linear Regression.")
    try:
        ts = pd.to_datetime(when)
        if ts.tzinfo is not None:
            ts = ts.tz_convert("UTC").tz_localize(None)
        day = ts.normalize()
    except Exception:
        day = pd.NaT
    if pd.isna(day):
        raise ValueError("That is not a date. Use the form YYYY-MM-DD.")
    if day < FIRST_DATE:
        raise ValueError(f"Please pick a date on or after {fmt(FIRST_DATE)}.")
    if (day - LAST_DATE).days > MAX_HORIZON:
        raise ValueError(f"Forecasts are limited to {MAX_HORIZON} days after {fmt(LAST_DATE)}.")
    name = info["models"][key]["name"]

    if day <= LAST_DATE:
        # Historical date: one-day-ahead prediction using only data before that day
        work = predict_next(key, close[close.index < day])
        pred, actual = work["price"], float(close.loc[day])
        hist = close[(close.index >= day - 60 * ONE_DAY) & (close.index <= day + 20 * ONE_DAY)]
        band = 1.645 * RESID_STD[key]
        return dict(
            mode="historical", model=key, model_name=name, date=fmt(day), predicted=pred, actual=actual,
            previous=work["from_close"], error_pct=abs(pred - actual) / actual * 100,
            low=pred * float(np.exp(-band)), high=pred * float(np.exp(band)),
            history=series(hist), working=work,
        )

    # Future date: Monte Carlo simulation driven by the chosen model
    horizon = (day - LAST_DATE).days
    sims = SIMULATIONS[key].paths(horizon)
    dates = [fmt(LAST_DATE + (i + 1) * ONE_DAY) for i in range(horizon)]
    q = {k: np.percentile(sims, v, axis=0).round(2).tolist()
         for k, v in {"p5": 5, "p25": 25, "p50": 50, "p75": 75, "p95": 95}.items()}
    final = sims[:, -1]
    last = float(close.iloc[-1])
    step = -(-horizon // MAX_SAMPLE_POINTS)  # ceiling division
    shown = sorted(set(range(horizon - 1, -1, -step)))  # always includes the last day
    return dict(
        mode="future", model=key, model_name=name, date=fmt(day), horizon=horizon, last_actual=last,
        last_date=fmt(LAST_DATE),
        predicted=float(np.median(final)), low=float(np.percentile(final, 5)), high=float(np.percentile(final, 95)),
        prob_up=float(np.mean(final > last) * 100),
        history=series(close.iloc[-120:]),
        forecast={"dates": dates, **q, "sample_days": [i + 1 for i in shown],
                  "samples": sims[:, shown].round(2).tolist()},
        working=predict_next(key, close),
    )


# ---------------------------------------------------------------- Routes
@app.route("/")
def index():
    return render_template("index.html", first=fmt(FIRST_DATE), last=fmt(LAST_DATE))


@app.route("/api/meta")
def meta():
    models = {k: {kk: vv for kk, vv in m.items() if kk != "resid_std"} for k, m in info["models"].items()}
    return jsonify(
        default_model=DEFAULT_MODEL, models=models, model_order=list(info["models"]),
        backtest_dates=info["backtest"]["dates"], backtest_actual=info["backtest"]["actual"],
        split=info["split"], last_date=fmt(LAST_DATE), first_date=fmt(FIRST_DATE),
        last_close=float(close.iloc[-1]), n_days=int(len(close)),
        daily={"start": fmt(close.index[0]), "closes": close.round(2).tolist()},
    )


@app.route("/predict")
def predict():
    try:
        return jsonify(make_prediction(request.args.get("model", DEFAULT_MODEL), request.args.get("datetime", "")))
    except ValueError as err:
        return jsonify(error=str(err)), 400


if __name__ == "__main__":
    app.run(debug=True)
