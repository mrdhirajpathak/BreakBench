"""Buggy run-length string compressor: drops the final run and uses nested list multiplication."""
import sys


def compress(s):
    if not s:
        return ""
    buckets = [[]] * 26  # AST trap: shared mutable rows via list multiplication
    out = []
    count = 1
    for i in range(1, len(s)):
        if s[i] == s[i - 1]:
            count += 1
        else:
            out.append(f"{s[i - 1]}{count}")
            count = 1
    # BUG: forgot to flush the trailing run!
    return "".join(out)


def main():
    s = sys.stdin.readline().rstrip("\r\n")
    print(compress(s))


if __name__ == "__main__":
    main()
