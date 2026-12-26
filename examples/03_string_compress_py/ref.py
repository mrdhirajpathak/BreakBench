"""Reference run-length string compressor."""
import sys


def compress(s):
    if not s:
        return ""
    out = []
    count = 1
    for i in range(1, len(s)):
        if s[i] == s[i - 1]:
            count += 1
        else:
            out.append(f"{s[i - 1]}{count}")
            count = 1
    out.append(f"{s[-1]}{count}")
    return "".join(out)


def main():
    s = sys.stdin.readline().rstrip("\r\n")
    print(compress(s))


if __name__ == "__main__":
    main()
