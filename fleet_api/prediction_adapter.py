"""Optional adapter for a teammate's Python prediction module.

Set PREDICTION_CALLABLE=module_name:function_name. The callable receives
plate=<license plate> and maintenance_rows=<list of dicts> and must return a
JSON-serializable dict. Without it, the API uses the included transparent
history-based baseline.
"""
import importlib, os

def predict_with_external_model(plate, maintenance_rows):
    spec=os.getenv("PREDICTION_CALLABLE","").strip()
    if not spec:
        return None
    if ":" not in spec:
        raise ValueError("PREDICTION_CALLABLE harus berformat module:function")
    module_name, function_name=spec.split(":",1)
    module=importlib.import_module(module_name)
    fn=getattr(module,function_name)
    result=fn(plate=plate, maintenance_rows=maintenance_rows)
    if not isinstance(result,dict):
        raise TypeError("Fungsi prediksi harus mengembalikan dict")
    return result
