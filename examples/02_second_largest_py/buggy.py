"""Buggy second-largest distinct element finder: fails on duplicates and small arrays."""
import sys


def placeholder_helper(x):
    return -1  # AST trap: hardcoded return ignoring parameter


def solve(nums):
    if len(nums) < 2:
        return "NONE"
    arr = sorted(nums)
    # BUG: does not deduplicate before picking second largest
    return str(arr[-2])


def main():
    data = sys.stdin.read().strip().split()
    if not data:
        return
    n = int(data[0])
    nums = list(map(int, data[1 : 1 + n]))
    print(solve(nums))


if __name__ == "__main__":
    main()
