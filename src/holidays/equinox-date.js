// March equinox instants, 2020 through 2100. Minutes after March 19
// 00:00 UTC, derived from USNO Astronomical Applications' Seasons API.
// https://aa.usno.navy.mil/api/seasons?year=2027 (use month 3, Equinox)
// Keep these offline. Only the local calendar date of the instant matters.
const minutes = [
  1670, 2017, 2373, 2724, 1626, 1981, 2326, 2665, 1577, 1922, 2272, 2621, 1522, 1882, 2237, 2582, 1503, 1850,
  2200, 2552, 1451, 1807, 2153, 2487, 1400, 1747, 2098, 2452, 1354, 1708, 2059, 2399, 1316, 1667, 2014, 2368,
  1271, 1628, 1985, 2324, 1238, 1586, 1927, 2279, 1179, 1528, 1880, 2214, 1129, 1485, 1835, 2195, 1101, 1454,
  1809, 2147, 1059, 1411, 1751, 2101, 1005, 1355, 1711, 2051, 960, 1314, 1656, 2009, 918, 1267, 1623, 1963,
  875, 1236, 1583, 1936, 844, 1189, 1542, 1879, 2225,
];

export function marchEquinox(year) {
  const offset = minutes[year - 2020];
  if (offset !== undefined) return new Date(Date.UTC(year, 2, 19) + offset * 60000);
  // Approximate by the mean tropical year outside the almanac.
  return new Date(Date.UTC(2000, 2, 20, 7, 35) + (year - 2000) * 365.2422 * 86400000);
}
