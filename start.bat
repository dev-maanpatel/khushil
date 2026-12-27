@echo off
rem Starts RenalAI on http://localhost:8000 and sets up whatever is missing.
setlocal
cd /d "%~dp0backend"
if not defined RENALAI_PORT set RENALAI_PORT=8000
set PY=.venv\Scripts\python.exe

if not exist %PY% (
  echo Creating the Python environment. This happens once and needs internet access.
  py -3.12 -m venv .venv || (echo Python 3.12 is required: https://www.python.org/downloads/ & pause & exit /b 1)
  %PY% -m pip install -r requirements.txt || (echo Installation failed. & pause & exit /b 1)
)
if not exist artifacts\results.json (
  echo Training the models. This takes a few minutes and happens once.
  %PY% -m app.ml.train || (echo Training failed. & pause & exit /b 1)
)
if not exist ..\frontend\dist\index.html (
  echo Building the website.
  pushd ..\frontend
  call npm install && call npm run build || (echo Build failed. Node.js 22 or later is required. & pause & exit /b 1)
  popd
)
echo RenalAI: http://localhost:%RENALAI_PORT%   Press Ctrl+C to stop.
if not defined RENALAI_NO_BROWSER start "" /min cmd /c "timeout /t 6 >nul & start http://localhost:%RENALAI_PORT%"
%PY% -m uvicorn app.main:app --host 127.0.0.1 --port %RENALAI_PORT%
if errorlevel 1 pause
