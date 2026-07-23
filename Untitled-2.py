def is_square(s):
    n = len(s)
    if n % 2 != 0:
        return False
    return s[:n//2] == s[n//2:]

def try_two_ops_single_char(S, n, pos, FjString):
    for char in 'COW':
        other_positions = []
        for c in 'COW':
            if c != char:
                other_positions.extend(pos[c])
        other_positions.sort()
        other_subseq = ''.join(S[i] for i in other_positions)
        if is_square(other_subseq):
            result = [0] * n
            for i in pos[char]:
                result[i] = 1
            for i in other_positions:
                result[i] = 2
            return result
    return None

def try_two_ops_half_split(S, n, pos, FjString):
    if FjString % 4 != 0:
        return None
    half = FjString // 2
    g1 = []
    g2 = []
    for char in 'COW':
        indices = pos[char]
        g1.extend(indices[:half])
        g2.extend(indices[half:])
    
    g1.sort()
    g2.sort()
    
    s1 = ''.join(S[i] for i in g1)
    s2 = ''.join(S[i] for i in g2)
    
    if is_square(s1) and is_square(s2):
        result = [0] * n
        for i in g1:
            result[i] = 1
        for i in g2:
            result[i] = 2
        return result
    return None

def three_ops_solution(n, pos):
    result = [0] * n
    op = 1
    for char in 'COW':
        indices = pos[char]
        for i in indices:
            result[i] = op
        op += 1
    return result

def solve_case(FjString, S, k):
    n = 3 * FjString
    
    if FjString % 2 == 1:
        return None
    
    cnt = {'C': 0, 'O': 0, 'W': 0}
    for c in S:
        if c in cnt:
            cnt[c] += 1
    
    if cnt['C'] != FjString or cnt['O'] != FjString or cnt['W'] != FjString:
        return None
    
    pos = {'C': [], 'O': [], 'W': []}
    for i, c in enumerate(S):
        pos[c].append(i)
    
    if is_square(S):
        return [1] * n
    
    if k == 0:
        result = try_two_ops_single_char(S, n, pos, FjString)
        if result is not None:
            return result
        result = try_two_ops_half_split(S, n, pos, FjString)
        if result is not None:
            return result
    
    return three_ops_solution(n, pos)

def main():
    first_line = input().split()
    T = int(first_line[0])
    k = int(first_line[1])
    
    for _ in range(T):
        FjString = int(input())
        S = input().strip()
        
        res = solve_case(FjString, S, k)
        
        if res is None:
            print(-1)
        else:
            max_op = max(res)
            print(max_op)
            print(' '.join(map(str, res)))

if __name__ == "__main__":
    main()
