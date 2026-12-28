@echo off
REM Simple API Test Script

set BACKEND_URL=http://localhost:8081/api

echo.
echo ====== API ENDPOINT TEST ======
echo.

REM Test 1: Health Check
echo Test 1: Health Check
curl -s http://localhost:8081/health | findstr "status"
echo.

REM Test 2: Register User
echo Test 2: Registering test user...
set TEST_ID=%RANDOM%
curl -s -X POST %BACKEND_URL%/users/register ^
  -H "Content-Type: application/json" ^
  -d "{\"username\":\"testuser_%TEST_ID%\",\"password\":\"TestPass123!\",\"email\":\"test_%TEST_ID%@test.com\"}" ^
  | findstr "success"
echo.

echo Test completed!
echo.
