from app.services.engine import detect, references, FEATURES
from app.services.data_generator import generate_synthetic_transactions
from pandas.testing import assert_frame_equal


def test_predictions_are_out_of_sample():
    df, _ = generate_synthetic_transactions(300, 123)
    train, cal = references()
    assert (len(train), len(cal)) == (4000, 2000)
    assert "is_fraud_simulated" not in FEATURES
    first = detect(df)
    df["is_fraud_simulated"] = ~df.is_fraud_simulated
    assert_frame_equal(first, detect(df))
    assert_frame_equal(first.iloc[:10], detect(df.iloc[:10]))
    assert_frame_equal(
        generate_synthetic_transactions(300, 123)[0],
        generate_synthetic_transactions(300, 123)[0],
    )
