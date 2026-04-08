@echo off
SET NODE_EXE="C:\Program Files\nodejs\node.exe"
IF NOT EXIST %NODE_EXE% (
    echo Error: Node.js not found at C:\Program Files\nodejs\node.exe
    echo Please install Node.js or update the path in this .bat file.
    pause
    exit /b
)
echo Starting Chitragupta Backend Server...
%NODE_EXE% server/index.js
pause
