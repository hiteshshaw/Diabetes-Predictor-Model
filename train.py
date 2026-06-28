import pandas as pd
import numpy as np
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix
import joblib
import json
import os

def main():
    print("=== Training Diabetes Prediction Model ===")
    
    # 1. Load the dataset
    data_path = 'diabetes.csv'
    if not os.path.exists(data_path):
        raise FileNotFoundError(f"Dataset not found at {data_path}")
        
    df = pd.read_csv(data_path)
    print(f"Dataset loaded successfully. Shape: {df.shape}")
    
    # 2. Clean the data
    # In Pima Indians dataset, 0 is invalid/missing for these columns:
    invalid_zero_cols = ['Glucose', 'BloodPressure', 'SkinThickness', 'Insulin', 'BMI']
    print(f"Replacing zero values in columns {invalid_zero_cols} with NaN...")
    
    df_cleaned = df.copy()
    for col in invalid_zero_cols:
        df_cleaned[col] = df_cleaned[col].replace(0, np.nan)
        
    # Split into features (X) and target (y)
    X = df_cleaned.drop(columns=['Outcome'])
    y = df_cleaned['Outcome']
    
    # 3. Train-Test Split (80% train, 20% test)
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=10, stratify=y
    )
    print(f"Split data into train (size: {X_train.shape[0]}) and test (size: {X_test.shape[0]})")
    
    # 4. Impute missing values (using Median strategy)
    imputer = SimpleImputer(strategy='median')
    X_train_imputed = imputer.fit_transform(X_train)
    X_test_imputed = imputer.transform(X_test)
    print("Data imputation complete.")
    
    # 5. Feature Scaling
    scaler = StandardScaler()
    X_train_scaled = scaler.fit_transform(X_train_imputed)
    X_test_scaled = scaler.transform(X_test_imputed)
    print("Feature scaling complete.")
    
    # 6. Train the Model (Logistic Regression)
    # We use class_weight='balanced' to handle any slight class imbalance and max_iter for convergence
    model = LogisticRegression(random_state=42, max_iter=1000)
    model.fit(X_train_scaled, y_train)
    print("Logistic Regression model trained.")
    
    # 7. Evaluate the Model
    y_pred = model.predict(X_test_scaled)
    y_pred_proba = model.predict_proba(X_test_scaled)[:, 1]
    
    accuracy = accuracy_score(y_test, y_pred)
    conf_matrix = confusion_matrix(y_test, y_pred)
    class_report = classification_report(y_test, y_pred, output_dict=True)
    
    print("\n--- Model Evaluation Results ---")
    print(f"Accuracy: {accuracy:.4f}")
    print("Confusion Matrix:")
    print(conf_matrix)
    print("Classification Report:")
    print(classification_report(y_test, y_pred))
    
    # 8. Save artifacts
    joblib.dump(imputer, 'imputer.joblib')
    joblib.dump(scaler, 'scaler.joblib')
    joblib.dump(model, 'model.joblib')
    print("\nArtifacts saved: 'imputer.joblib', 'scaler.joblib', 'model.joblib'")
    
    # 9. Save metrics to a JSON file for the dashboard
    metrics = {
        "accuracy": float(accuracy),
        "precision": float(class_report['weighted avg']['precision']),
        "recall": float(class_report['weighted avg']['recall']),
        "f1_score": float(class_report['weighted avg']['f1-score']),
        "confusion_matrix": conf_matrix.tolist(),
        "feature_names": list(X.columns)
    }
    with open('metrics.json', 'w') as f:
        json.dump(metrics, f, indent=4)
    print("Metrics saved to 'metrics.json'")

if __name__ == '__main__':
    main()
