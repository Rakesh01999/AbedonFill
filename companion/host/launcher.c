/*
 * Native Messaging launcher for the AbedonFill Companion.
 *
 * Chrome launches this executable directly. It locates the bundled Node
 * runtime and host script next to itself and forwards stdin/stdout/stderr, so
 * the Node host speaks the native messaging protocol over the inherited
 * handles. No arguments are used, nothing is executed from user input, and
 * the only paths used are fixed relative to this executable.
 *
 * Build (MinGW):  gcc -O2 -s -o bin\abedonfill-host.exe launcher.c
 */

#include <windows.h>
#include <stdio.h>
#include <string.h>

static int dirOfSelf(char *out, DWORD size) {
    DWORD len = GetModuleFileNameA(NULL, out, size);
    if (len == 0 || len >= size) return 0;
    char *slash = strrchr(out, '\\');
    if (!slash) return 0;
    *slash = '\0';
    return 1;
}

int main(void) {
    char base[MAX_PATH];
    if (!dirOfSelf(base, MAX_PATH)) return 1;

    char nodePath[MAX_PATH + 32];
    char hostPath[MAX_PATH + 32];
    if (_snprintf(nodePath, sizeof(nodePath), "%s\\node.exe", base) < 0) return 1;
    if (_snprintf(hostPath, sizeof(hostPath), "%s\\host.mjs", base) < 0) return 1;

    if (GetFileAttributesA(nodePath) == INVALID_FILE_ATTRIBUTES) {
        fprintf(stderr, "AbedonFill Companion: bundled node.exe is missing\n");
        return 2;
    }
    if (GetFileAttributesA(hostPath) == INVALID_FILE_ATTRIBUTES) {
        fprintf(stderr, "AbedonFill Companion: host.mjs is missing\n");
        return 2;
    }

    char commandLine[MAX_PATH * 2 + 64];
    if (_snprintf(commandLine, sizeof(commandLine), "\"%s\" \"%s\"", nodePath, hostPath) < 0) return 1;

    STARTUPINFOA startup;
    PROCESS_INFORMATION process;
    ZeroMemory(&startup, sizeof(startup));
    startup.cb = sizeof(startup);
    startup.dwFlags = STARTF_USESTDHANDLES;
    startup.hStdInput = GetStdHandle(STD_INPUT_HANDLE);
    startup.hStdOutput = GetStdHandle(STD_OUTPUT_HANDLE);
    startup.hStdError = GetStdHandle(STD_ERROR_HANDLE);
    ZeroMemory(&process, sizeof(process));

    if (!CreateProcessA(NULL, commandLine, NULL, NULL, TRUE, CREATE_NO_WINDOW, NULL, NULL, &startup, &process)) {
        fprintf(stderr, "AbedonFill Companion: could not start the host runtime\n");
        return 3;
    }

    WaitForSingleObject(process.hProcess, INFINITE);
    DWORD exitCode = 1;
    GetExitCodeProcess(process.hProcess, &exitCode);
    CloseHandle(process.hThread);
    CloseHandle(process.hProcess);
    return (int)exitCode;
}
