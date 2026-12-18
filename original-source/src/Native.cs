using System;
using System.Runtime.InteropServices;
using P=System.IntPtr;

// This project is 64-bit only. Windows x64 uses a single calling convention.
static class Native {
    internal static readonly P Z=P.Zero;
    internal static T Proc<T>(P instance,int index) where T:class {
        P fn=Marshal.ReadIntPtr(Marshal.ReadIntPtr(instance),IntPtr.Size*index);
        return (T)(object)Marshal.GetDelegateForFunctionPointer(fn,typeof(T));
    }
    internal static void Check(int hr,string what) {
        if(hr<0)throw new Exception(what+" (0x"+hr.ToString("X8")+")",Marshal.GetExceptionForHR(hr));
    }
    internal static void Drop(ref P instance){if(instance!=Z)Marshal.Release(instance);instance=Z;}
}
