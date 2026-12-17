# From the project root, run powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tools\Review.ps1
$ErrorActionPreference='Stop'
$root=[IO.Directory]::GetParent([IO.Path]::GetDirectoryName($MyInvocation.MyCommand.Path)).FullName
if ([Environment]::CurrentDirectory -ne $root) {throw 'Run this command in the project folder.'}
$env:TEMP=$root+'\tmp'
$env:TMP=$env:TEMP
[IO.Directory]::CreateDirectory($env:TEMP) | Out-Null
[IO.Directory]::CreateDirectory($root+'\work') | Out-Null
$compiler=[Microsoft.CSharp.CSharpCodeProvider]::new()
$options=[System.CodeDom.Compiler.CompilerParameters]::new()
$options.GenerateExecutable=$true
$options.MainClass='RawReview'
$options.OutputAssembly=$root+'\work\Review.exe'
$options.TempFiles=[System.CodeDom.Compiler.TempFileCollection]::new($env:TEMP,$false)
$options.CompilerOptions='/unsafe /optimize+ /platform:x64 /debug- /nowarn:0649'
foreach($lib in @('System','System.Core','System.Drawing','System.Windows.Forms','System.Numerics')){
    $options.ReferencedAssemblies.Add($lib+'.dll') | Out-Null
}
[string[]]$files=[IO.Directory]::GetFiles($root+'\src','*.cs') + @($root+'\tools\Review.cs')
$result=$compiler.CompileAssemblyFromFile($options, $files)
foreach($message in $result.Errors){ Write-Host $message }
if ($result.Errors.HasErrors) {exit 1}
$start=[Diagnostics.ProcessStartInfo]::new($options.OutputAssembly)
$start.WorkingDirectory=$root
$start.UseShellExecute=$false
$start.CreateNoWindow=$true
$start.RedirectStandardOutput=$true
$process=[Diagnostics.Process]::Start($start)
while (($line=$process.StandardOutput.ReadLine()) -ne $null){Write-Output $line}
$process.WaitForExit()
exit $process.ExitCode
