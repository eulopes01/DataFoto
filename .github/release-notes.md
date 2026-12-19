## Download

Installers are in the files below. Download **only from this page**: copies from the Actions tab, other sites or messages are not official.

- Windows: `DataFoto_*_x64-setup.exe` (recommended) or `DataFoto_*_x64_*.msi`
- Linux: `.deb` or `.AppImage`

## Check the file before installing

`SHA256SUMS.txt` lists the expected SHA-256 of every file. Compare it with yours:

- Windows (PowerShell): `Get-FileHash .\DataFoto_*_x64-setup.exe -Algorithm SHA256`
- Linux: `sha256sum -c SHA256SUMS.txt --ignore-missing`

If the values differ, do not install it.

## Windows warning

These installers are **not signed yet**, so Windows SmartScreen shows "Windows protected your computer". After checking the SHA-256 above, choose "More info", then "Run anyway".
