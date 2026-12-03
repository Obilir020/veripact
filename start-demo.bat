@echo off
set "PATH=C:\Program Files\nodejs;%PATH%"
echo ========================================================
echo   VeriPact ($VPACT) - Local Blockchain + Web3 Launcher
echo ========================================================
echo.
echo [1/3] Starting Local Hardhat EVM Node (Port 8545)...
start "VeriPact Hardhat EVM" cmd /k "set PATH=C:\Program Files\nodejs;%PATH% && cd /d "%~dp0contracts" && npx.cmd hardhat node"

timeout /t 5 /nobreak >nul

echo [2/3] Deploying Smart Contracts & Seeding Demo Deal...
cd /d "%~dp0contracts"
call npx.cmd hardhat run scripts/deploy.ts --network localhost
call npx.cmd hardhat run scripts/seed-demo.ts --network localhost

echo [3/3] Starting Next.js Web3 Interface on http://localhost:3000 ...
cd /d "%~dp0web"
start "" "http://localhost:3000"
call npm.cmd run dev
