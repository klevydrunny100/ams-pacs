' Duplo-clique uma vez. Depois, "Abrir no AMS PACS" abre sem a barra do browser.
Option Explicit

Dim sh, fso
Set sh = CreateObject("Wscript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

Function FindEdge()
  Dim paths(2), i
  paths(0) = sh.ExpandEnvironmentStrings("%ProgramFiles(x86)%") & "\Microsoft\Edge\Application\msedge.exe"
  paths(1) = sh.ExpandEnvironmentStrings("%ProgramFiles%") & "\Microsoft\Edge\Application\msedge.exe"
  paths(2) = sh.ExpandEnvironmentStrings("%LocalAppData%") & "\Microsoft\Edge\Application\msedge.exe"
  For i = 0 To 2
    If fso.FileExists(paths(i)) Then
      FindEdge = paths(i)
      Exit Function
    End If
  Next
  FindEdge = ""
End Function

Sub Register()
  Dim scriptPath
  scriptPath = WScript.ScriptFullName
  sh.RegWrite "HKCU\Software\Classes\amspac\", "URL:AMS PACS", "REG_SZ"
  sh.RegWrite "HKCU\Software\Classes\amspac\URL Protocol", "", "REG_SZ"
  sh.RegWrite "HKCU\Software\Classes\amspac\shell\open\command\", _
    "wscript.exe //B """ & scriptPath & """ ""%1""", "REG_SZ"
  MsgBox "Pronto." & vbCrLf & vbCrLf & _
    "Volta ao Orthanc e clica em Abrir no AMS PACS." & vbCrLf & _
    "O visual abre como aplicacao, sem a barra do browser.", _
    vbInformation, "AMS PACS"
End Sub

Sub OpenApp(raw)
  Dim http, edgePath
  http = raw
  If LCase(Left(http, 7)) = "amspac:" Then http = Mid(http, 8)
  If Left(http, 1) = """" Then http = Mid(http, 2)
  If Right(http, 1) = """" Then http = Left(http, Len(http) - 1)
  edgePath = FindEdge()
  If edgePath = "" Then
    MsgBox "Microsoft Edge nao foi encontrado neste PC.", vbCritical, "AMS PACS"
    Exit Sub
  End If
  sh.Run """" & edgePath & """ --app=""" & http & """", 1, False
End Sub

If WScript.Arguments.Count = 0 Then
  Register
Else
  OpenApp WScript.Arguments(0)
End If
