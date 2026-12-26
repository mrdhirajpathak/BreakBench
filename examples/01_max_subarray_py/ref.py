"""Reference O(n) Kadane's algorithm handling all-negative arrays and empty inputs."""
import sys


def solve(nums):
    if not nums:
        return 0
    best = nums[0]
    cur = nums[0]
    for x in nums[1:]:
        cur = max(x, cur + x)
        best = max(best, cur)
    return best


def main():
    data = sys.stdin.read().strip().split()
    if not data:
        return
    n = int(data[0])
    nums = list(map(int, data[1 : 1 + n]))
    print(solve(nums))


if __name__ == "__main__":
    main()
