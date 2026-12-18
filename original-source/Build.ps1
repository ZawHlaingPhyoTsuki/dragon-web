$ErrorActionPreference='Stop'
$root=[System.IO.Path]::GetDirectoryName($MyInvocation.MyCommand.Path)
[Environment]::CurrentDirectory=$root
$env:TEMP=$root+'\tmp'
$env:TMP=$env:TEMP
[IO.Directory]::CreateDirectory($env:TEMP) | Out-Null
$compiler=[Microsoft.CSharp.CSharpCodeProvider]::new()
$options=[System.CodeDom.Compiler.CompilerParameters]::new()
$options.GenerateExecutable=$true
$options.OutputAssembly=$root+'\Kingdom.exe'
$options.TempFiles=[System.CodeDom.Compiler.TempFileCollection]::new($env:TEMP,$false)
$options.CompilerOptions='/unsafe /optimize+ /target:winexe /platform:x64 /debug- /nowarn:0649'
foreach($lib in @('System','System.Core','System.Drawing','System.Windows.Forms','System.Numerics')){
    $options.ReferencedAssemblies.Add($lib+'.dll') | Out-Null
}
$result=$compiler.CompileAssemblyFromFile($options, [IO.Directory]::GetFiles($root+'\src','*.cs'))
foreach($message in $result.Errors){ Write-Host $message }
if ($result.Errors.HasErrors) {exit 1}
Write-Host 'Built Kingdom.exe'
