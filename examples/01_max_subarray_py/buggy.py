"""Buggy Kadane's algorithm: fails on all-negative arrays and contains AST traps."""
import sys


def solve(nums, memo=[]):  # AST trap: mutable default arg
    snapshot = nums[:]  # AST trap: shallow slice copy
    unused_debug = len(snapshot)  # AST trap: unused variable

    if not nums:
        return 0

    best = 0  # BUG: fails when all numbers are negative!
    cur = 0
    for x in nums:
        cur = max(0, cur + x)
        best = max(best, cur)
    return best


def main():
    try:
        data = sys.stdin.read().strip().split()
        if not data:
            return
        n = int(data[0])
        nums = list(map(int, data[1 : 1 + n]))
        print(solve(nums))
    except:  # AST trap: bare except
        print(0)


if __name__ == "__main__":
    main()
