#!/usr/bin/env python3
"""Educational scalar numerical verification; Python standard library only.
No experimental data or full CFD solver is used. Output: deterministic CSV.
Run: python convergence_lab.py > convergence_results.csv
"""
import csv
import math
import sys


def run():
    rows = []
    previous = {}
    for n in (16, 32, 64, 128):
        h = 1.0 / n
        # Independent reference: d²sin(pi*x)/dx² = -pi²sin(pi*x).
        exact = [-math.pi**2 * math.sin(math.pi * i * h) for i in range(1, n)]
        nodes = [math.sin(math.pi * i * h) for i in range(n + 1)]
        approx = [(nodes[i-1] - 2*nodes[i] + nodes[i+1]) / h**2 for i in range(1, n)]
        derivative_error = math.sqrt(sum((a-b)**2 for a,b in zip(approx, exact)) / (n-1))
        # An unrelated integration check: integral of exp(x), x in [0,1].
        vals = [math.exp(i*h) for i in range(n+1)]
        integral = h * (0.5*vals[0] + sum(vals[1:-1]) + 0.5*vals[-1])
        integral_error = abs(integral - math.expm1(1))
        for case, err in (("second_derivative_rms", derivative_error), ("trapezoid_absolute", integral_error)):
            order = math.log2(previous[case] / err) if case in previous else None
            rows.append((case, n, h, err, order))
            previous[case] = err
    return rows


def main():
    writer = csv.writer(sys.stdout, lineterminator='\n')
    writer.writerow(('case', 'intervals', 'h', 'absolute_error', 'observed_order'))
    for case, n, h, err, order in run():
        writer.writerow((case, n, f'{h:.8f}', f'{err:.10e}', '' if order is None else f'{order:.6f}'))

if __name__ == '__main__':
    main()
