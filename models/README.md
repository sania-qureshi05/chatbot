# models/

Trained model weights land here — this folder is intentionally empty in
version control except for this README (see `.gitignore`: `*.pt` is
excluded because trained weights are large binary artifacts that don't
belong in git history).

| File | Created by | Used by |
|---|---|---|
| `best.pt` | `training/train.py` (copied from the best-mAP checkpoint) | `backend/app/ai/analyzer.py` for real inference, `training/validate.py`/`test.py` by default |
| `last.pt` | `training/train.py` (final-epoch checkpoint) | manual use only |
| `training_summary.json` | `training/train.py` | `training/evaluate.py`, backend `/api/model/status` |

If `best.pt` is missing, the backend falls back to `DEMO_MODE` behavior (see
root `README.md`) and the frontend's Model Performance / Training pages show
**"No trained model available. Run training first."** instead of any
number — the app never fabricates a metric for a model that doesn't exist.

To populate this folder: follow `dataset/README.md` to add your dataset,
then `training/README.md` to run the training pipeline.
