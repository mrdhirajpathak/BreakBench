// Reference C++ solution: checks if any two distinct indices (i < j) sum to 0.
#include <iostream>
#include <unordered_set>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    int n;
    if (!(cin >> n)) return 0;
    unordered_set<long long> seen;
    bool found = false;
    for (int i = 0; i < n; ++i) {
        long long x;
        cin >> x;
        if (seen.count(-x)) {
            found = true;
        }
        seen.insert(x);
    }
    cout << (found ? "YES" : "NO") << "\n";
    return 0;
}
