"""Reference second-largest distinct element finder."""
import sys


def solve(nums):
    distinct = sorted(set(nums))
    if len(distinct) < 2:
        return "NONE"
    return str(distinct[-2])


def main():
    data = sys.stdin.read().strip().split()
    if not data:
        return
    n = int(data[0])
    nums = list(map(int, data[1 : 1 + n]))
    print(solve(nums))


if __name__ == "__main__":
    main()
