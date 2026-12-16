; Ganchos del instalador NSIS de Tauri para SimProX Desktop.
; Agrega en la última pantalla una tercera casilla, «Ver las novedades de esta versión», desmarcada por defecto.
; Abre NOVEDADES.txt, que viaja dentro del instalador: funciona sin conexión.
!include "LogicLib.nsh"
!include "nsDialogs.nsh"
!include "WinMessages.nsh"

Var SimproxNovedadesCheck

; Si la carpeta de instalación hereda la compresión NTFS (los íconos se ven con
; dos flechas azules), la deja sin comprimir. Es silencioso y si falla no
; interrumpe la instalación.
!macro NSIS_HOOK_POSTINSTALL
  nsExec::Exec 'compact /u /s:"$INSTDIR" /i /q'
  Pop $0
!macroend

!macro NSIS_HOOK_PREFINISHPAGE
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW SimproxFinishShow
  !define MUI_PAGE_CUSTOMFUNCTION_LEAVE SimproxFinishLeave
!macroend

Function SimproxFinishShow
  ; Las casillas de la plantilla se crean con nsDialogs y no tienen un identificador fijo. Se recorren los botones del
  ; diálogo, se toma el de más abajo y la casilla nueva se ubica debajo, con su mismo ancho, alto y tipografía.
  ; $HWNDPARENT contiene el diálogo interno de NSIS (#32770) y este, a su vez, el diálogo de nsDialogs con las casillas.
  FindWindow $0 "#32770" "" $HWNDPARENT
  FindWindow $9 "#32770" "" $0
  ${If} $9 != 0
    StrCpy $0 $9
  ${EndIf}
  StrCpy $1 0
  StrCpy $R0 0
  StrCpy $R1 0
  StrCpy $R2 0
  StrCpy $R3 0
  StrCpy $R4 0
  ${Do}
    FindWindow $1 "BUTTON" "" $0 $1
    ${If} $1 == 0
      ${Break}
    ${EndIf}
    System::Alloc 16
    Pop $2
    System::Call 'user32::GetWindowRect(p r1, p r2)'
    System::Call 'user32::MapWindowPoints(p 0, p r0, p r2, i 2)'
    System::Call '*$2(i .r3, i .r4, i .r5, i .r6)'
    System::Free $2
    ${If} $6 > $R0
      StrCpy $R0 $6
      StrCpy $R1 $3
      IntOp $R2 $5 - $3
      IntOp $R3 $6 - $4
      StrCpy $R4 $1
    ${EndIf}
  ${Loop}
  ${If} $R4 == 0
    Return
  ${EndIf}
  IntOp $R0 $R0 + 6
  nsDialogs::CreateControl BUTTON ${__NSD_CheckBox_STYLE} ${__NSD_CheckBox_EXSTYLE} $R1 $R0 $R2 $R3 "Ver las novedades de esta versión"
  Pop $SimproxNovedadesCheck
  SendMessage $R4 ${WM_GETFONT} 0 0 $8
  SendMessage $SimproxNovedadesCheck ${WM_SETFONT} $8 1
  SetCtlColors $SimproxNovedadesCheck "" "transparent"
  ${NSD_Uncheck} $SimproxNovedadesCheck
FunctionEnd

Function SimproxFinishLeave
  ${If} $SimproxNovedadesCheck == ""
    Return
  ${EndIf}
  ${NSD_GetState} $SimproxNovedadesCheck $0
  ${If} $0 == ${BST_CHECKED}
    ExecShell "open" "$INSTDIR\NOVEDADES.txt"
  ${EndIf}
FunctionEnd
