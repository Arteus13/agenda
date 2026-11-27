Set WshShell = CreateObject("WScript.Shell")
WshShell.Run "cmd /c ""set ELECTRON_RUN_AS_NODE=& start """" ""C:\MAMP\htdocs\agenda\electron-overlay\node_modules\electron\dist\electron.exe"" ""C:\MAMP\htdocs\agenda\electron-overlay""""", 0, False
