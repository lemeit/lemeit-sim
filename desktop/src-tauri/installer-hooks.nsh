; Ganchos del instalador NSIS de Tauri para SimProX Desktop.
; Agrega en la última pantalla el enlace «Ver las novedades de esta versión», con el mecanismo propio de MUI2
; (MUI_FINISHPAGE_LINK). Abre NOVEDADES.txt, que viaja dentro del instalador: funciona sin conexión.
; Una tercera casilla creada a mano no aparecía de forma confiable, por eso se usa el enlace nativo.

; Si la carpeta de instalación hereda la compresión NTFS (los íconos se ven con
; dos flechas azules), la deja sin comprimir. Es silencioso y si falla no
; interrumpe la instalación.
!macro NSIS_HOOK_POSTINSTALL
  nsExec::Exec 'compact /u /s:"$INSTDIR" /i /q'
  Pop $0
!macroend

!macro NSIS_HOOK_PREFINISHPAGE
  !define MUI_FINISHPAGE_LINK "Ver las novedades de esta versión"
  !define MUI_FINISHPAGE_LINK_LOCATION "$INSTDIR\NOVEDADES.txt"
  !define MUI_FINISHPAGE_LINK_COLOR "0066CC"
!macroend
