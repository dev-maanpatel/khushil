"""The 24 clinical attributes of the UCI CKD dataset: single source of truth for API, models, UI and reports."""

SECTIONS = {
    "patient": "Patient Information",
    "urine": "Urine Examination",
    "blood": "Blood Examination",
    "history": "Medical History",
}


def _num(key, label, section, unit, lo, hi, step, desc, ref=None):
    return dict(key=key, label=label, section=section, kind="numeric", unit=unit, min=lo, max=hi, step=step,
                options=None, description=desc, reference=ref)


def _ord(key, label, section, unit, levels, desc, ref=None):
    return dict(key=key, label=label, section=section, kind="ordinal", unit=unit, min=levels[0], max=levels[-1],
                step=None, options=[{"value": v, "label": f"{v:.3f}" if key == "sg" else str(v)} for v in levels],
                description=desc, reference=ref)


def _bin(key, label, section, zero, one, desc):
    """Binary attribute: `one` is the clinically abnormal token and is encoded as 1."""
    return dict(key=key, label=label, section=section, kind="binary", unit=None, min=0, max=1, step=None,
                options=[{"value": 0, "label": zero[1], "token": zero[0]}, {"value": 1, "label": one[1], "token": one[0]}],
                description=desc, reference=None)


NORMAL, ABNORMAL = ("normal", "Normal"), ("abnormal", "Abnormal")
ABSENT, PRESENT = ("notpresent", "Not present"), ("present", "Present")
NO, YES = ("no", "No"), ("yes", "Yes")

# min/max are wide plausibility limits used to reject typing errors, NOT reference ranges.
ATTRIBUTES = [
    _num("age", "Age", "patient", "years", 1, 120, 1, "Age of the patient in years."),
    _num("bp", "Blood pressure", "patient", "mm Hg", 30, 250, 1,
         "Blood pressure recorded as a single value; the report interprets it as diastolic pressure.", "Diastolic: below 80"),
    _ord("sg", "Specific gravity", "urine", None, [1.005, 1.010, 1.015, 1.020, 1.025],
         "Concentration of urine relative to water. Low values can reflect reduced concentrating ability.", "1.005 to 1.030"),
    _ord("al", "Albumin", "urine", "grade 0-5", [0, 1, 2, 3, 4, 5],
         "Albumin (protein) in urine on a 0 to 5 dipstick-style grade.", "Grade 0"),
    _ord("su", "Sugar", "urine", "grade 0-5", [0, 1, 2, 3, 4, 5],
         "Glucose in urine on a 0 to 5 dipstick-style grade.", "Grade 0"),
    _bin("rbc", "Red blood cells", "urine", NORMAL, ABNORMAL, "Appearance of red blood cells in the urine sample."),
    _bin("pc", "Pus cells", "urine", NORMAL, ABNORMAL, "Pus cells (white blood cells) in the urine sample."),
    _bin("pcc", "Pus cell clumps", "urine", ABSENT, PRESENT, "Whether pus cells are clumped together, which can accompany infection."),
    _bin("ba", "Bacteria", "urine", ABSENT, PRESENT, "Whether bacteria were seen in the urine sample."),
    _num("bgr", "Blood glucose random", "blood", "mg/dL", 20, 800, 1, "Blood glucose taken at a random time of day.", "Below 140"),
    _num("bu", "Blood urea", "blood", "mg/dL", 1, 500, 0.1, "Urea in blood, a waste product normally cleared by the kidneys.", "About 15 to 40"),
    _num("sc", "Serum creatinine", "blood", "mg/dL", 0.1, 80, 0.1, "Creatinine in blood, a muscle waste product filtered by the kidneys.", "About 0.6 to 1.3"),
    _num("sod", "Sodium", "blood", "mEq/L", 4, 200, 0.1, "Sodium concentration in blood.", "135 to 145"),
    _num("pot", "Potassium", "blood", "mEq/L", 1, 50, 0.1, "Potassium concentration in blood.", "3.5 to 5.0"),
    _num("hemo", "Haemoglobin", "blood", "g/dL", 2, 25, 0.1, "Oxygen-carrying protein in red blood cells; often reduced in CKD-related anaemia.", "About 12 to 17"),
    _num("pcv", "Packed cell volume", "blood", "%", 5, 70, 1, "Share of blood volume made up of red blood cells (haematocrit).", "About 36 to 50"),
    _num("wc", "White blood cell count", "blood", "cells/cumm", 1000, 50000, 100, "White blood cells per cubic millimetre of blood.", "4,000 to 11,000"),
    _num("rc", "Red blood cell count", "blood", "millions/cmm", 1, 10, 0.1, "Red blood cells in millions per cubic millimetre of blood.", "About 4.0 to 6.0"),
    _bin("htn", "Hypertension", "history", NO, YES, "Recorded history of high blood pressure."),
    _bin("dm", "Diabetes mellitus", "history", NO, YES, "Recorded history of diabetes."),
    _bin("cad", "Coronary artery disease", "history", NO, YES, "Recorded history of coronary artery disease."),
    _bin("appet", "Appetite", "history", ("good", "Good"), ("poor", "Poor"), "Patient-reported appetite."),
    _bin("pe", "Pedal oedema", "history", NO, YES, "Swelling of the feet or ankles."),
    _bin("ane", "Anaemia", "history", NO, YES, "Recorded history of anaemia."),
]

FEATURES = [a["key"] for a in ATTRIBUTES]
BY_KEY = {a["key"]: a for a in ATTRIBUTES}
NUMERIC = [a["key"] for a in ATTRIBUTES if a["kind"] == "numeric"]
ORDINAL = [a["key"] for a in ATTRIBUTES if a["kind"] == "ordinal"]
BINARY = [a["key"] for a in ATTRIBUTES if a["kind"] == "binary"]
CATEGORICAL = ORDINAL + BINARY
TARGET = "class"
TARGET_MAP = {"ckd": 1, "notckd": 0}
ALIASES = {"wbcc": "wc", "rbcc": "rc", "classification": "class"}


def label_of(key: str) -> str:
    return BY_KEY[key]["label"]


def format_value(key: str, value) -> str:
    """Human-readable value with unit or category label."""
    if value is None or value != value:
        return "Missing"
    a = BY_KEY[key]
    if a["kind"] == "binary":
        return a["options"][int(round(value))]["label"]
    if key == "sg":
        return f"{value:.3f}"
    text = f"{value:,.0f}" if key == "wc" else f"{value:g}"
    return f"{text} {a['unit']}" if a["unit"] and a["kind"] == "numeric" else text
