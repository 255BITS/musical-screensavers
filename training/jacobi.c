// CPU inner loops for ParticleGAN's zero_eigh_symmetric.
// Adapted from the two identical loops in _unified_v20 and _unified_v21.
// Copyright (c) 2025-2026 Martyn Garcia. See notices/ParticleGAN-MIT.txt.
#include <math.h>
#include <immintrin.h>
typedef __m256d (*Hypot)(__m256d, __m256d);

void sweep(double *restrict a, double *restrict v, int n, int rounds) {
    for (int k = 0; k < rounds; ++k) {
        for (int p = 0; p < n - 1; ++p) {
            for (int q = p + 1; q < n; ++q) {
                double u = a[p * n + p];
                double w = a[q * n + q];
                double x = a[p * n + q];
                if (!(fabs(x) > 1e-15 * (fabs(u) + fabs(w) + 1e-30)))
                    continue;
                double tau = (w - u) / (2.0 * x);
                double t = (tau >= 0 ? 1.0 : -1.0) /
                           (fabs(tau) + hypot(tau, 1.0));
                double c = 1.0 / sqrt(1.0 + t * t);
                double s = t * c;
                for (int j = 0; j < n; ++j) {
                    if (j != p && j != q) {
                        double h = a[p * n + j];
                        double b = a[q * n + j];
                        a[p * n + j] = a[j * n + p] = c * h - s * b;
                        a[q * n + j] = a[j * n + q] = s * h + c * b;
                    }
                    double l = v[j * n + p];
                    double r = v[j * n + q];
                    v[j * n + p] = c * l - s * r;
                    v[j * n + q] = s * l + c * r;
                }
                a[p * n + p] = u - t * x;
                a[q * n + q] = w + t * x;
                a[p * n + q] = a[q * n + p] = 0.0;
            }
        }
    }
}

typedef __m256d Four;
static inline Four scalar(double x) { return _mm256_set1_pd(x); }
static inline Four absolute(Four x) {
    return _mm256_andnot_pd(scalar(-0.), x);
}
static inline Four pick(Four mask, Four a, Four b) {
    return _mm256_blendv_pd(b, a, mask);
}

// Each lane follows a separate matrix. Always use the same p,q order.
// One matrix uses the scalar libm hypot above. The 64-matrix batch
// needs the vector hypot from the pinned AVX2 build of PyTorch.
void sweep4(Four *restrict a, Four *restrict v, int n, int rounds, Hypot hypot4) {
    const Four zero = scalar(0.);
    const Four one = scalar(1.);
    for (int k = 0; k < rounds; ++k) {
        for (int p = 0; p < n - 1; ++p) {
            for (int q = p + 1; q < n; ++q) {
                Four u = a[p * n + p], w = a[q * n + q], x = a[p * n + q];
                Four tolerance = scalar(1e-15) * (absolute(u) + absolute(w) + scalar(1e-30));
                Four active = _mm256_cmp_pd(absolute(x), tolerance, _CMP_GT_OQ);
                if (!_mm256_movemask_pd(active)) continue;
                Four safe = pick(active, x, one);
                Four tau = (w - u) / (scalar(2.) * safe);
                Four sign = pick(_mm256_cmp_pd(tau, zero, _CMP_GE_OQ), one, -one);
                Four t = pick(active, sign / (absolute(tau) + hypot4(tau, one)), zero);
                Four c = one / _mm256_sqrt_pd(one + t * t);
                Four s = t * c;
                for (int j = 0; j < n; ++j) {
                    if (j != p && j != q) {
                        Four h = a[p * n + j], b = a[q * n + j];
                        a[p * n + j] = a[j * n + p] = c * h - s * b;
                        a[q * n + j] = a[j * n + q] = s * h + c * b;
                    }
                    Four l = v[j * n + p], r = v[j * n + q];
                    v[j * n + p] = c * l - s * r;
                    v[j * n + q] = s * l + c * r;
                }
                a[p * n + p] = u - t * x;
                a[q * n + q] = w + t * x;
                a[p * n + q] = a[q * n + p] = pick(active, zero, x);
            }
        }
    }
}
