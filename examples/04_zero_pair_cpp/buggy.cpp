// Buggy C++ pair-sum counter: counts self-pairs (i == j) when checking for two equal elements summing to 0.
#include <iostream>
#include <vector>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    int n;
    if (!(cin >> n)) return 0;
    vector<long long> a(n);
    for (int i = 0; i < n; ++i) cin >> a[i];

    // Check if any two distinct indices sum to 0 (BUG: j starts at 0 and allows i == j!)
    bool found = false;
    for (int i = 0; i < n; ++i) {
        for (int j = 0; j < n; ++j) {
            if (a[i] + a[j] == 0) {
                found = true;
            }
        }
    }
    cout << (found ? "YES" : "NO") << "\n";
    return 0;
}
