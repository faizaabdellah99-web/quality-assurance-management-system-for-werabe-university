@echo off
rem Needs Node.js 20+ and a running MongoDB.
cd /d "%~dp0"
node setup.mjs || goto :error
cd backend
call npm install || goto :error
cd ..\frontend
call npm install || goto :error
call npm run build || goto :error
cd ..\backend
call npm run seed || goto :error
echo Open http://localhost:4000
call npm start || goto :error
goto :eof
:error
echo Something failed. Check that Node.js is installed and MongoDB is running.
pause
