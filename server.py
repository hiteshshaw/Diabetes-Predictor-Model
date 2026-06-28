import http.server
import socketserver
import json
import os
import joblib
import numpy as np

PORT = 8000

# Load trained models
imputer = None
scaler = None
model = None

try:
    if os.path.exists('imputer.joblib') and os.path.exists('scaler.joblib') and os.path.exists('model.joblib'):
        imputer = joblib.load('imputer.joblib')
        scaler = joblib.load('scaler.joblib')
        model = joblib.load('model.joblib')
        print("Trained model, imputer, and scaler loaded successfully.")
    else:
        print("WARNING: Model files not found. Please run train.py first to generate them.")
except Exception as e:
    print(f"Error loading model files: {e}")

class PredictionServerHandler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path == '/api/metrics':
            self.send_response(200)
            self.send_header('Content-type', 'application/json')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            try:
                metrics_file = 'metrics.json'
                if os.path.exists(metrics_file):
                    with open(metrics_file, 'r') as f:
                        metrics_data = json.load(f)
                else:
                    metrics_data = {"error": "metrics.json not found. Run train.py first."}
                self.wfile.write(json.dumps(metrics_data).encode('utf-8'))
            except Exception as e:
                self.wfile.write(json.dumps({"error": str(e)}).encode('utf-8'))
        else:
            # Serve standard static files
            super().do_GET()
            
    def do_POST(self):
        if self.path == '/api/predict':
            # Check if models are loaded
            global imputer, scaler, model
            if imputer is None or scaler is None or model is None:
                # Attempt to reload if they weren't loaded initially
                try:
                    imputer = joblib.load('imputer.joblib')
                    scaler = joblib.load('scaler.joblib')
                    model = joblib.load('model.joblib')
                except Exception as e:
                    self.send_response(500)
                    self.send_header('Content-type', 'application/json')
                    self.send_header('Access-Control-Allow-Origin', '*')
                    self.end_headers()
                    self.wfile.write(json.dumps({"success": False, "error": f"Model not loaded: {str(e)}"}).encode('utf-8'))
                    return

            content_length = int(self.headers['Content-Length'])
            post_data = self.rfile.read(content_length)
            
            try:
                data = json.loads(post_data.decode('utf-8'))
                
                # Extract features in exact order of the dataset:
                # Pregnancies, Glucose, BloodPressure, SkinThickness, Insulin, BMI, DiabetesPedigreeFunction, Age
                features = [
                    float(data.get('pregnancies', 0)),
                    float(data.get('glucose', 0)),
                    float(data.get('bloodPressure', 0)),
                    float(data.get('skinThickness', 0)),
                    float(data.get('insulin', 0)),
                    float(data.get('bmi', 0)),
                    float(data.get('diabetesPedigreeFunction', 0)),
                    float(data.get('age', 0))
                ]
                
                # Preprocess: Replace 0 with np.nan for columns where 0 is invalid
                # (Glucose, BloodPressure, SkinThickness, Insulin, BMI)
                cleaned_features = list(features)
                for idx in [1, 2, 3, 4, 5]:
                    if cleaned_features[idx] == 0:
                        cleaned_features[idx] = np.nan
                
                features_array = np.array(cleaned_features).reshape(1, -1)
                
                # 1. Impute missing values using the loaded SimpleImputer
                imputed_features = imputer.transform(features_array)
                
                # 2. Scale features using the loaded StandardScaler
                scaled_features = scaler.transform(imputed_features)
                
                # 3. Predict class and probabilities
                prediction = int(model.predict(scaled_features)[0])
                probability = float(model.predict_proba(scaled_features)[0][1])
                
                response = {
                    "success": True,
                    "prediction": prediction,
                    "probability": probability
                }
                
                self.send_response(200)
                self.send_header('Content-type', 'application/json')
                self.send_header('Access-Control-Allow-Origin', '*')
                self.end_headers()
                self.wfile.write(json.dumps(response).encode('utf-8'))
                
            except Exception as e:
                self.send_response(500)
                self.send_header('Content-type', 'application/json')
                self.send_header('Access-Control-Allow-Origin', '*')
                self.end_headers()
                self.wfile.write(json.dumps({"success": False, "error": str(e)}).encode('utf-8'))
        else:
            self.send_response(404)
            self.end_headers()

    def do_OPTIONS(self):
        self.send_response(200)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.end_headers()

def run(server_class=http.server.HTTPServer, handler_class=PredictionServerHandler):
    server_address = ('', PORT)
    httpd = server_class(server_address, handler_class)
    print(f"Starting server on port {PORT}...")
    print(f"Open http://localhost:{PORT} in your browser to interact with the application.")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server.")
        httpd.server_close()

if __name__ == '__main__':
    run()
