@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js LTS, then run this file again.
  pause
  exit /b 1
)
echo This deploys the Public website and its blog Functions.
echo In the link step, choose the EXISTING nobirstrategy.online PUBLIC project.
echo Do not choose the Admin project or create a new project.
call npx --yes netlify-cli login
if errorlevel 1 goto failed
call npx --yes netlify-cli link
if errorlevel 1 goto failed
call npx --yes netlify-cli deploy --prod --dir . --functions netlify/functions --no-build
if errorlevel 1 goto failed
echo Deployment completed. Follow START-HERE-BN.md for Search Console checks.
pause
exit /b 0
:failed
echo Deployment did not complete. Keep this error window and share the message.
pause
exit /b 1
