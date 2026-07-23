import sys
input = sys.stdin.readline

def min_chips(A, B, cA, cB, x):
    """
    Compute minimum final A chips for given initial state and x additional chips.
    f(a) = A + a + floor((B + x - a) / cB) * cA for a in [0, x]
    We need to find the minimum over all valid a.
    
    Key insight: Local minima occur at y = k*cB - 1 (just before multiples of cB),
    where y = B + x - a.
    """
    candidates = []
    
    # a = 0: all additional chips are B
    candidates.append(A + ((B + x) // cB) * cA)
    
    # a = x: all additional chips are A
    candidates.append(A + x + (B // cB) * cA)
    
    # Local minima are at y = k*cB - 1 for k >= 1
    # k ranges from ceil((B + 1) / cB) to (B + x + 1) // cB
    k_min = (B + cB) // cB  # ceil((B + 1) / cB)
    k_max = (B + x + 1) // cB
    
    if k_min <= k_max:
        # Check both boundary k values since minimum could be at either
        # depending on whether cA > cB or cA < cB
        for k in [k_min, k_max]:
            if k >= 1:
                y = k * cB - 1
                if B <= y <= B + x:
                    a = B + x - y
                    if 0 <= a <= x:
                        candidates.append(A + a + (y // cB) * cA)
    
    return min(candidates)

def solve():
    A, B, cA, cB, fA = map(int, input().split())
    
    # Already have enough
    if A >= fA:
        print(0)
        return
    
    # Check if x = 0 works
    if min_chips(A, B, cA, cB, 0) >= fA:
        print(0)
        return
    
    # Binary search on x
    lo, hi = 0, 2 * 10**18
    
    while lo < hi:
        mid = (lo + hi) // 2
        if min_chips(A, B, cA, cB, mid) >= fA:
            hi = mid
        else:
            lo = mid + 1
    
    print(lo)

T = int(input())
for _ in range(T):
    solve()
