; Ganchos del instalador NSIS de Tauri para SimProX Desktop.
; Agrega en la última pantalla una tercera casilla, «Ver las novedades de esta versión», desmarcada por defecto.
; Abre NOVEDADES.txt, que viaja dentro del instalador: funciona sin conexión.
!include "LogicLib.nsh"
!include "nsDialogs.nsh"
!include "WinMessages.nsh"

Var SimproxNovedadesCheck

!macro NSIS_HOOK_PREFINISHPAGE
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW SimproxFinishShow
  !define MUI_PAGE_CUSTOMFUNCTION_LEAVE SimproxFinishLeave
!macroend

Function SimproxFinishShow
  ; La casilla se ubica justo debajo de la que crea la plantilla («crear acceso directo», id 1204).
  FindWindow $0 "#32770" "" $HWNDPARENT
  GetDlgItem $1 $0 1204
  System::Alloc 16
  Pop $2
  System::Call 'user32::GetWindowRect(p r1, p r2)'
  System::Call 'user32::MapWindowPoints(p 0, p r0, p r2, i 2)'
  System::Call '*$2(i .r3, i .r4, i .r5, i .r6)'
  System::Free $2
  IntOp $5 $5 - $3
  IntOp $7 $6 - $4
  IntOp $6 $6 + 6
  nsDialogs::CreateControl BUTTON ${__NSD_CheckBox_STYLE} ${__NSD_CheckBox_EXSTYLE} $3 $6 $5 $7 "Ver las novedades de esta versión"
  Pop $SimproxNovedadesCheck
  SendMessage $1 ${WM_GETFONT} 0 0 $8
  SendMessage $SimproxNovedadesCheck ${WM_SETFONT} $8 1
  SetCtlColors $SimproxNovedadesCheck "" "transparent"
  ${NSD_Uncheck} $SimproxNovedadesCheck
FunctionEnd

Function SimproxFinishLeave
  ${NSD_GetState} $SimproxNovedadesCheck $0
  ${If} $0 == ${BST_CHECKED}
    ExecShell "open" "$INSTDIR\NOVEDADES.txt"
  ${EndIf}
FunctionEnd
