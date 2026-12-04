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

Function UrlDecode(s)
  Dim i, c, out
  out = ""
  i = 1
  Do While i <= Len(s)
    c = Mid(s, i, 1)
    If c = "%" And i + 2 <= Len(s) Then
      out = out & Chr(CLng("&H" & Mid(s, i + 1, 2)))
      i = i + 3
    Else
      out = out & c
      i = i + 1
    End If
  Loop
  UrlDecode = out
End Function

Sub OpenApp(raw)
  Dim http, edgePath, p
  http = raw
  p = InStr(1, LCase(http), "url=")
  If p > 0 Then
    http = UrlDecode(Mid(http, p + 4))
  ElseIf LCase(Left(http, 7)) = "amspac:" Then
    http = Mid(http, 8)
  End If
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
