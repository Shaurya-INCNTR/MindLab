import sys

def main():
    inp = sys.stdin.buffer.read().split()
    ptr = 0
    N = int(inp[ptr]); ptr += 1
    K = int(inp[ptr]); ptr += 1
    Q = int(inp[ptr]); ptr += 1
    
    grid = [[0]*(N+1) for _ in range(N+1)]
    W = N - K + 1
    ws = [[0]*W for _ in range(W)]
    
    mx = 0
    res = []
    
    for _ in range(Q):
        r = int(inp[ptr]); ptr += 1
        c = int(inp[ptr]); ptr += 1
        v = int(inp[ptr]); ptr += 1
        
        d = v - grid[r][c]
        grid[r][c] = v
        
        i0 = max(0, r - K)
        i1 = min(r, W)
        j0 = max(0, c - K)
        j1 = min(c, W)
        
        i = i0
        while i < i1:
            row = ws[i]
            j = j0
            while j < j1:
                row[j] += d
                if row[j] > mx:
                    mx = row[j]
                j += 1
            i += 1
        
        res.append(mx)
    
    sys.stdout.write('\n'.join(map(str, res)))

main()
