[build]
  command = "npm run build"

[deploy]
  command = "uvicorn app.main:app --host 0.0.0.0 --port 8000"