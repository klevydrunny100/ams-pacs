Option Explicit

Dim sh, fso, here, dest, msg, n
Set sh = CreateObject("Wscript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

If WScript.Arguments.Count = 0 Then
  On Error Resume Next
  CreateObject("Shell.Application").ShellExecute "wscript.exe", """" & WScript.ScriptFullName & """ elevated", "", "runas", 1
  If Err.Number <> 0 Then
    MsgBox "O Windows pediu permissao e foi recusada." & vbCrLf & vbCrLf & _
      "Cria as pastas a mao:" & vbCrLf & _
      "Este PC, Disco Local C:, botao direito, Novo, Pasta, nome AMS-PACS." & vbCrLf & _
      "Dentro dela cria db, Plugins e AMS-VIEWER." & vbCrLf & _
      "Quando pedir administrador, clica em Continuar.", _
      vbExclamation, "AMS PACS"
  End If
  WScript.Quit
End If

here = fso.GetParentFolderName(WScript.ScriptFullName)
EnsureFolder "C:\AMS-PACS"
EnsureFolder "C:\AMS-PACS\db"
EnsureFolder "C:\AMS-PACS\Plugins"
EnsureFolder "C:\AMS-PACS\AMS-VIEWER"

dest = ""
If fso.FolderExists("C:\Program Files\Orthanc Server\Configuration") Then
  dest = "C:\Program Files\Orthanc Server\Configuration"
ElseIf fso.FolderExists("C:\Program Files (x86)\Orthanc Server\Configuration") Then
  dest = "C:\Program Files (x86)\Orthanc Server\Configuration"
End If

n = 0
If dest <> "" Then
  n = n + CopyOne("orthanc.json", dest)
  n = n + CopyOne("dicomweb.json", dest)
  n = n + CopyOne("serve-folders.json", dest)
  msg = "Pastas criadas em C:\AMS-PACS." & vbCrLf & vbCrLf & _
    n & " ficheiros copiados para:" & vbCrLf & dest & vbCrLf & vbCrLf & _
    "Agora reinicia o Orthanc em services.msc."
Else
  msg = "Pastas criadas em C:\AMS-PACS." & vbCrLf & vbCrLf & _
    "O Orthanc ainda nao esta instalado, por isso os ficheiros nao foram copiados." & vbCrLf & _
    "Instala o Orthanc e volta a dar duplo-clique neste ficheiro."
End If

MsgBox msg, vbInformation, "AMS PACS"

Sub EnsureFolder(p)
  If Not fso.FolderExists(p) Then fso.CreateFolder p
End Sub

Function CopyOne(name, folder)
  Dim src
  src = here & "\" & name
  If fso.FileExists(src) Then
    fso.CopyFile src, folder & "\" & name, True
    CopyOne = 1
  Else
    CopyOne = 0
  End If
End Function
