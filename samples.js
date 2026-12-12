/* Sample projects, one per template. Everything here is sample data for trying the studio out: the medal table is
   the Asian Games all-time table from this folder's CSV, the map uses PPAC state data from the atlas, the
   streamgraph uses the real NASA APOD archive (stories/apod-subjects), the timeline real Project Mercury flights
   (stories/project-mercury), and the rest is fictional or illustrative. */
(function (global) {
"use strict";
const csv = text => text.trim().split("\n").map(line => {
  const out = []; let cur = "", q = false;
  for (const ch of line) {
    if (ch === '"') q = !q;
    else if (ch === "," && !q) { out.push(cur); cur = ""; }
    else cur += ch;
  }
  out.push(cur);
  return out;
});

// deterministic "city growth" table for the bar chart race
function raceData() {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const cities = [["Aurora", "North"], ["Brightwater", "South"], ["Cedar Falls", "East"], ["Dunmore", "North"], ["Eastvale", "East"],
    ["Fairhaven", "South"], ["Glenrock", "West"], ["Harborview", "West"], ["Ironbridge", "North"], ["Juniper", "South"],
    ["Kingsport", "East"], ["Lakeside", "West"], ["Millbrook", "North"], ["Northgate", "East"]];
  const years = []; for (let y = 2000; y <= 2024; y += 2) years.push(String(y));
  const rows = [["City", "Region", ...years]];
  for (const [name, region] of cities) {
    let v = 0.6 + rnd() * 3.4;
    const g = 0.005 + rnd() * 0.09;
    const row = [name, region];
    for (let i = 0; i < years.length; i++) { row.push(v.toFixed(2)); v *= 1 + g * (0.4 + rnd() * 1.4); }
    rows.push(row);
  }
  return rows;
}


// fictional "homes with rooftop solar" by state and year, for the map's year filter (deterministic, clearly
// labelled as fictional in the sample; the real PPAC data in this folder has only one edition)
function mapYearsData() {
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const states = ["Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh",
    "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand",
    "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha",
    "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal"];
  const small = new Set(["Andaman and Nicobar Islands", "Arunachal Pradesh", "Chandigarh", "Dadra and Nagar Haveli and Daman and Diu", "Goa", "Ladakh",
    "Lakshadweep", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Puducherry", "Sikkim", "Tripura"]);
  const rows = [["State", "Year", "Homes with rooftop solar (thousands)"]];
  const plan = states.map(st => ({ st, base: (small.has(st) ? 0.5 + rnd() * 4 : 8 + rnd() * 70), g: 0.18 + rnd() * 0.5 }));
  for (let y = 2022; y <= 2026; y++) for (const p of plan) rows.push([p.st, String(y), (p.base * (1 + p.g) ** (y - 2022)).toFixed(1)]);
  return rows;
}

// CO2 per person in 2024 for every country, with its world region (stories/co2-per-person/build.py)
const CO2_REGIONS = () => csv(`Country,Region,Tonnes per person
Afghanistan,Asia,0.25
Albania,Europe,1.59
Algeria,Africa,4.23
Andorra,Europe,5.18
Angola,Africa,0.59
Anguilla,Latin America and the Caribbean,10.13
Antigua and Barbuda,Latin America and the Caribbean,7.09
Argentina,Latin America and the Caribbean,3.74
Armenia,Asia,2.50
Aruba,Latin America and the Caribbean,8.52
Australia,Oceania,14.48
Austria,Europe,6.18
Azerbaijan,Asia,3.85
Bahamas,Latin America and the Caribbean,7.65
Bahrain,Asia,24.27
Bangladesh,Asia,0.62
Barbados,Latin America and the Caribbean,4.83
Belarus,Europe,6.16
Belgium,Europe,7.28
Belize,Latin America and the Caribbean,1.91
Benin,Africa,0.42
Bermuda,North America,8.51
Bhutan,Asia,2.09
Bolivia,Latin America and the Caribbean,2.31
Bonaire Sint Eustatius and Saba,Latin America and the Caribbean,4.95
Bosnia and Herzegovina,Europe,6.14
Botswana,Africa,2.96
Brazil,Latin America and the Caribbean,2.28
British Virgin Islands,Latin America and the Caribbean,4.87
Brunei,Asia,26.05
Bulgaria,Europe,4.68
Burkina Faso,Africa,0.28
Burundi,Africa,0.07
Cambodia,Asia,1.24
Cameroon,Africa,0.33
Canada,North America,13.42
Cape Verde,Africa,1.13
Central African Republic,Africa,0.07
Chad,Africa,0.14
Chile,Latin America and the Caribbean,3.98
China,Asia,8.66
Colombia,Latin America and the Caribbean,1.75
Comoros,Africa,0.64
Congo,Africa,1.40
Cook Islands,Oceania,5.82
Costa Rica,Latin America and the Caribbean,1.71
Cote d'Ivoire,Africa,0.46
Croatia,Europe,4.76
Cuba,Latin America and the Caribbean,2.23
Curacao,Latin America and the Caribbean,12.34
Cyprus,Europe,5.37
Czechia,Europe,7.04
Democratic Republic of Congo,Africa,0.05
Denmark,Europe,4.75
Djibouti,Africa,0.48
Dominica,Latin America and the Caribbean,2.58
Dominican Republic,Latin America and the Caribbean,2.90
East Timor,Asia,0.48
Ecuador,Latin America and the Caribbean,2.54
Egypt,Africa,2.22
El Salvador,Latin America and the Caribbean,1.42
Equatorial Guinea,Africa,3.70
Eritrea,Africa,0.21
Estonia,Europe,6.11
Eswatini,Africa,0.84
Ethiopia,Africa,0.14
Faroe Islands,Europe,13.09
Fiji,Oceania,1.56
Finland,Europe,5.30
France,Europe,3.97
French Polynesia,Oceania,3.27
Gabon,Africa,2.13
Gambia,Africa,0.29
Georgia,Asia,3.10
Germany,Europe,6.77
Ghana,Africa,0.61
Greece,Europe,5.31
Greenland,North America,11.08
Grenada,Latin America and the Caribbean,3.22
Guatemala,Latin America and the Caribbean,1.08
Guinea,Africa,0.27
Guinea-Bissau,Africa,0.15
Guyana,Latin America and the Caribbean,5.43
Haiti,Latin America and the Caribbean,0.25
Honduras,Latin America and the Caribbean,1.19
Hong Kong,Asia,4.49
Hungary,Europe,4.14
Iceland,Europe,9.67
India,Asia,2.20
Indonesia,Asia,2.87
Iran,Asia,8.66
Iraq,Asia,5.07
Ireland,Europe,6.34
Israel,Asia,5.61
Italy,Europe,5.09
Jamaica,Latin America and the Caribbean,2.96
Japan,Asia,7.77
Jordan,Asia,2.01
Kazakhstan,Asia,13.94
Kenya,Africa,0.38
Kiribati,Oceania,0.54
Kuwait,Asia,26.25
Kyrgyzstan,Asia,1.64
Laos,Asia,3.14
Latvia,Europe,3.45
Lebanon,Asia,2.70
Lesotho,Africa,1.10
Liberia,Africa,0.15
Libya,Africa,8.84
Liechtenstein,Europe,3.30
Lithuania,Europe,4.39
Luxembourg,Europe,10.46
Macao,Asia,1.47
Madagascar,Africa,0.14
Malawi,Africa,0.09
Malaysia,Asia,8.16
Maldives,Asia,4.37
Mali,Africa,0.28
Malta,Europe,3.20
Marshall Islands,Oceania,4.11
Mauritania,Africa,1.01
Mauritius,Africa,3.68
Mexico,Latin America and the Caribbean,3.52
Micronesia (country),Oceania,1.33
Moldova,Europe,1.75
Mongolia,Asia,12.86
Montenegro,Europe,3.72
Montserrat,Latin America and the Caribbean,6.02
Morocco,Africa,1.81
Mozambique,Africa,0.25
Myanmar,Asia,0.58
Namibia,Africa,1.15
Nauru,Oceania,5.13
Nepal,Asia,0.63
Netherlands,Europe,6.30
New Caledonia,Oceania,18.06
New Zealand,Oceania,6.23
Nicaragua,Latin America and the Caribbean,0.81
Niger,Africa,0.12
Nigeria,Africa,0.58
Niue,Oceania,4.14
North Korea,Asia,2.36
North Macedonia,Europe,3.63
Norway,Europe,6.67
Oman,Asia,15.65
Pakistan,Asia,0.72
Palau,Oceania,12.76
Palestine,Asia,0.87
Panama,Latin America and the Caribbean,2.81
Papua New Guinea,Oceania,0.79
Paraguay,Latin America and the Caribbean,1.15
Peru,Latin America and the Caribbean,2.05
Philippines,Asia,1.51
Poland,Europe,7.08
Portugal,Europe,3.41
Qatar,Asia,41.27
Romania,Europe,3.60
Russia,Europe,12.29
Rwanda,Africa,0.14
Saint Helena,Africa,2.17
Saint Kitts and Nevis,Latin America and the Caribbean,5.54
Saint Lucia,Latin America and the Caribbean,2.99
Saint Pierre and Miquelon,North America,9.79
Saint Vincent and the Grenadines,Latin America and the Caribbean,2.54
Samoa,Oceania,1.13
Sao Tome and Principe,Africa,0.60
Saudi Arabia,Asia,20.38
Senegal,Africa,0.76
Serbia,Europe,6.24
Seychelles,Africa,5.00
Sierra Leone,Africa,0.17
Singapore,Asia,9.24
Sint Maarten (Dutch part),Latin America and the Caribbean,16.55
Slovakia,Europe,5.28
Slovenia,Europe,6.02
Solomon Islands,Oceania,0.36
Somalia,Africa,0.07
South Africa,Africa,6.87
South Korea,Asia,11.29
South Sudan,Africa,0.14
Spain,Europe,4.60
Sri Lanka,Asia,0.90
Sudan,Africa,0.35
Suriname,Latin America and the Caribbean,4.71
Sweden,Europe,3.59
Switzerland,Europe,3.60
Syria,Asia,1.29
Taiwan,Asia,11.30
Tajikistan,Asia,1.01
Tanzania,Africa,0.29
Thailand,Asia,3.74
Togo,Africa,0.33
Tonga,Oceania,1.46
Trinidad and Tobago,Latin America and the Caribbean,22.93
Tunisia,Africa,2.66
Turkey,Asia,5.87
Turkmenistan,Asia,10.81
Turks and Caicos Islands,Latin America and the Caribbean,8.14
Tuvalu,Oceania,1.18
Uganda,Africa,0.13
Ukraine,Europe,3.76
United Arab Emirates,Asia,20.13
United Kingdom,Europe,4.53
United States,North America,14.20
Uruguay,Latin America and the Caribbean,2.35
Uzbekistan,Asia,3.83
Vanuatu,Oceania,0.60
Venezuela,Latin America and the Caribbean,4.08
Vietnam,Asia,3.67
Wallis and Futuna,Oceania,2.70
Yemen,Asia,0.25
Zambia,Africa,0.56
Zimbabwe,Africa,0.82`);
const CO2_SOURCE = { source: "Our World in Data, from the Global Carbon Budget (CC BY 4.0); regions: UN groups via mledoze/countries (ODbL)", sourceUrl: "https://github.com/owid/co2-data" };

const SAMPLES = {
  bar: {
    name: "G20 growth forecast",
    data: csv(`Country,GDP growth %,Region
India,6.4,Asia
Indonesia,5.0,Asia
China,4.6,Asia
Argentina,3.5,Americas
Turkiye,2.9,Mid. East
S. Korea,2.6,Asia
Brazil,2.4,Americas
U.S.,2.3,Americas
Australia,1.9,Oceania
Saudi Arabia,1.7,Mid. East
Mexico,1.2,Americas
EU,1.2,Europe
Canada,1.1,Americas
Russia,1.1,Europe
S. Africa,1.1,Africa
UK,1.0,Europe
Germany,0.7,Europe
France,0.6,Europe
Japan,0.6,Asia
Italy,0.5,Europe`),
    bindings: { label: 0, values: [1], color: 2, filter: null },
    settings: { kicker: "Sample data", title: "Asian economies lead the G20 growth table", subtitle: "Projected GDP growth, %", suffix: "%", decimals: "1", source: "Sample data for the studio" },
  },
  column: {
    name: "Asian Games medals",
    data: csv(`Nation,Gold,Silver,Bronze
China,1674,1105,791
Japan,1084,1104,1054
South Korea,787,722,916
Iran,192,202,217
India,183,239,357
Kazakhstan,165,180,292
Thailand,144,189,311
North Korea,120,162,189
Chinese Taipei,118,164,304
Uzbekistan,105,138,171`),
    bindings: { label: 0, values: [1, 2, 3], color: null, filter: null },
    settings: { mode: "stacked", title: "China, Japan and South Korea dominate the all-time Asian Games table", subtitle: "Medals won, 1951 to 2022, top ten nations", colorOverrides: "Gold: #eda100\nSilver: #8c9bab\nBronze: #c2561f", source: "Asian Games medal table (Asian Games Medals Data CSV)", compact: true },
  },
  line: {
    name: "Online vs retail sales",
    data: csv(`Month,Online,Retail
2024-01,980,1528
2024-02,1043,1439
2024-03,1254,1492
2024-04,1350,1547
2024-05,1296,1256
2024-06,1490,1382
2024-07,1601,1369
2024-08,1599,1490
2024-09,1778,1531
2024-10,1851,
2024-11,1921,1327
2024-12,1969,1327
2025-01,2133,1449
2025-02,2093,1282
2025-03,2220,1271
2025-04,2347,1265
2025-05,2428,1492
2025-06,2602,1448
2025-07,2649,1452
2025-08,2777,1477
2025-09,2754,1437
2025-10,2834,1268
2025-11,2934,1503
2025-12,3045,1382`),
    bindings: { x: 0, values: [1, 2] },
    settings: { kicker: "Sample data", title: "Online sales have doubled in two years while retail stalls", subtitle: "Monthly sales, $ thousands", prefix: "$", source: "Fictional sample data", note: "The gap in October 2024 is a missing month." },
  },
  scatter: {
    name: "Income and life expectancy",
    data: csv(`Country,Region,GDP per capita $k,Life expectancy,Population m
Country A,Asia,4,70,891
Country B,Asia,12,76,882
Country C,Asia,38,84,467
Country D,Asia,8,73,880
Country E,Europe,45,83,199
Country F,Europe,52,81,828
Country G,Europe,21,79,492
Country H,Africa,2,60,817
Country I,Africa,5,62,101
Country J,Africa,3,62,315
Country K,Americas,65,78,97
Country L,Americas,14,77,834
Country M,Americas,9,71,614
Country N,Oceania,55,84,468`),
    bindings: { x: 2, y: 3, size: 4, color: 1, label: 0, filter: null },
    settings: { title: "Richer countries live longer, up to a point", subtitle: "Bubble size shows population", logX: true, xTitle: "GDP per capita, $ thousands (log scale)", yTitle: "Life expectancy, years", source: "Fictional sample data" },
  },
  pie: {
    name: "Household budget",
    data: csv(`Category,Monthly spend
Housing,1600
Food,900
Transport,700
Health,450
Leisure,400
Education,350
Other,600`),
    bindings: { label: 0, value: 1, filter: null },
    settings: { title: "Housing takes a third of the budget", subtitle: "Monthly spending, $", prefix: "$", source: "Fictional sample data" },
  },
  race: {
    name: "City growth race",
    data: raceData(),
    bindings: { label: 0, values: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14], color: 1 },
    settings: { title: "The fastest-growing cities, 2000 to 2024", subtitle: "Population, millions", decimals: "2", source: "Fictional sample data", topN: 10 },
  },
  sankey: {
    name: "Energy flows",
    data: csv(`Source,Carrier,End use,TWh
Fossil: Coal,Electricity,Industry,120
Fossil: Coal,Electricity,Homes,60
Fossil: Coal,Heat,Industry,40
Fossil: Gas,Electricity,Homes,90
Fossil: Gas,Electricity,Services,50
Fossil: Gas,Heat,Homes,110
Fossil: Gas,Heat,Services,30
Fossil: Oil,Fuel,Transport,210
Fossil: Oil,Fuel,Industry,30
Fossil: Oil,Heat,Homes,20
Fossil: Oil,,Losses,35
Clean: Renewables,Electricity,Homes,80
Clean: Renewables,Electricity,Services,25
Clean: Renewables,Electricity,Industry,55
Clean: Renewables,Fuel,Transport,25`),
    bindings: { steps: [0, 1, 2], value: 3 },
    settings: { title: "Oil still moves the transport system", subtitle: "Energy flows from source to end use, TWh", suffix: " TWh", hatch: "Losses", source: "Fictional sample data",
      note: "Write “Group: Name” in a cell (Fossil: Coal) to group nodes under a heading. Leave a middle cell blank to skip a stage, as the losses row does." },
  },
  treemap: {
    name: "Population by region",
    data: csv(`Country,Region,Population m
Country A,Asia,891
Country B,Asia,882
Country C,Asia,467
Country D,Asia,880
Country E,Europe,199
Country F,Europe,828
Country G,Europe,492
Country H,Africa,817
Country I,Africa,101
Country J,Africa,315
Country K,Americas,97
Country L,Americas,834
Country M,Americas,614
Country N,Oceania,468`),
    bindings: { label: 0, value: 2, group: 1, filter: null },
    settings: { title: "Asia holds the largest share of the population", subtitle: "Population, millions", suffix: "m", source: "Fictional sample data" },
  },
  map: {
    name: "Rooftop solar by state (fictional)",
    data: mapYearsData(),
    bindings: { label: 0, value: 2, filter: 1 },
    settings: { kicker: "Fictional sample data", title: "Homes with rooftop solar, by state", subtitle: "Thousands of homes, 2022 to 2026. Use the year buttons to step through time.",
      legendTitle: "Thousand homes", decimals: "0", filterStart: "last", steps: "interval", stepEvery: "100", scaleMin: "0", scaleMax: "600", source: "Fictional sample data for trying the year filter",
      note: "The colour scale is fixed at 0 to 600 in steps of 100 (Colour steps: Fixed interval), so years compare directly." },
  },
  stream: {
    name: "What APOD shows",
    data: csv(`Quarter,Comets & meteors,Planets,Earth & sky,Sun & Moon,Nebulae,Stars & clusters,Galaxies,Spaceflight,Other
2007-01,13,17,6,12,17,4,11,2,8
2007-04,4,19,8,14,18,5,15,5,2
2007-07,3,16,15,10,10,6,13,4,15
2007-10,14,16,10,8,15,7,12,3,6
2008-01,8,19,8,7,16,4,13,10,6
2008-04,3,27,13,5,13,5,16,6,3
2008-07,6,14,11,14,15,10,15,3,4
2008-10,3,19,9,11,22,4,13,4,6
2009-01,7,18,10,11,24,5,7,2,6
2009-04,3,12,15,10,13,3,16,7,9
2009-07,4,15,15,7,18,8,14,3,7
2009-10,10,11,11,7,18,7,16,5,7
2010-01,2,14,12,12,11,5,15,9,8
2010-04,3,18,11,9,14,4,16,6,7
2010-07,7,16,15,14,13,2,17,1,5
2010-10,8,14,15,9,14,5,17,1,8
2011-01,1,17,6,15,17,4,13,5,8
2011-04,2,16,10,13,10,7,15,8,10
2011-07,9,15,18,7,11,5,14,9,4
2011-10,12,11,7,16,15,3,14,2,12
2012-01,5,13,14,12,15,6,18,1,6
2012-04,4,18,10,17,9,6,8,4,14
2012-07,3,25,18,9,14,5,12,4,2
2012-10,6,13,15,13,19,5,12,3,6
2013-01,16,14,12,6,16,4,13,3,6
2013-04,7,15,17,15,15,4,11,1,6
2013-07,8,11,17,10,17,5,18,3,3
2013-10,22,10,11,12,16,4,10,0,7
2014-01,3,16,13,11,16,6,14,4,5
2014-04,5,12,16,14,14,3,16,5,6
2014-07,7,14,21,8,17,2,12,5,6
2014-10,12,14,10,15,22,1,9,3,6
2015-01,9,16,13,14,13,2,16,3,4
2015-04,6,17,10,13,11,8,16,2,8
2015-07,9,26,13,9,12,2,11,6,4
2015-10,10,17,12,8,17,7,16,3,2
2016-01,4,16,13,10,13,7,17,2,9
2016-04,4,18,12,12,19,1,10,3,12
2016-07,9,21,13,13,12,4,10,5,5
2016-10,4,13,14,11,18,7,15,6,4
2017-01,4,21,14,8,20,2,15,2,4
2017-04,5,16,15,6,12,8,19,0,10
2017-07,6,19,11,24,13,3,9,2,5
2017-10,11,9,9,11,17,3,13,3,16
2018-01,5,12,12,13,21,2,16,3,6
2018-04,4,23,11,12,12,4,11,6,8
2018-07,10,14,16,14,14,1,12,3,8
2018-10,14,14,10,8,19,2,10,7,7
2019-01,7,12,10,11,19,6,17,1,7
2019-04,4,18,14,6,15,6,15,6,7
2019-07,3,17,12,12,20,5,13,6,4
2019-10,6,15,15,10,17,6,13,6,4
2020-01,4,15,12,10,11,13,12,7,7
2020-04,8,18,16,9,11,2,10,4,12
2020-07,21,20,6,10,15,3,8,3,6
2020-10,4,17,14,8,20,6,12,5,6
2021-01,4,21,18,8,14,3,17,2,3
2021-04,2,14,8,15,14,11,15,6,6
2021-07,13,18,9,11,16,3,15,1,6
2021-10,17,8,9,16,14,6,11,4,7
2022-01,5,12,15,14,17,6,14,0,7
2022-04,3,17,8,17,11,7,16,4,8
2022-07,10,19,13,10,19,4,11,4,2
2022-10,5,12,8,11,25,4,12,6,9
2023-01,11,14,15,7,21,5,14,0,3
2023-04,2,17,11,10,17,6,19,1,8
2023-07,12,15,10,10,14,9,15,4,3
2023-10,6,11,18,19,17,1,9,3,8
2024-01,5,11,5,17,22,5,14,6,6
2024-04,6,7,12,22,13,5,15,1,10
2024-07,13,12,16,11,17,9,7,4,3
2024-10,17,9,9,4,15,3,16,4,15
2025-01,9,15,7,15,17,6,14,2,5
2025-04,3,22,10,10,11,3,22,4,6
2025-07,16,9,9,13,20,9,8,3,5
2025-10,10,13,5,8,15,1,8,1,4`),
    bindings: { x: 0, values: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
    settings: { kicker: "NASA Astronomy Picture of the Day", title: "Comets and eclipses make the biggest waves",
      subtitle: "Days per quarter that APOD featured each subject, 2007 to 2025. Most subjects hold steady (grey); comets, eclipses and Mars landings come in bursts.",
      suffix: " days", decimals: "0", height: "500", highlight: "Comets & meteors, Sun & Moon, Planets",
      streamNotes: `2008-05 | Planets | Phoenix lands on Mars
2012-08 | Planets | Curiosity lands on Mars
2013-11 | Comets | Comet ISON
2015-07 | Planets | New Horizons passes Pluto
2017-08 | Sun | Great American Eclipse
2020-07 | Comets | Comet NEOWISE
2024-04 | Sun | Total eclipse over North America
2024-10 | Comets | Comet Tsuchinshan–ATLAS`,
      source: "NASA APOD archive via TidyTuesday 2026-01-20 ({astropic}, Erin Grand)", sourceUrl: "https://github.com/rfordatascience/tidytuesday/blob/main/data/2026/2026-01-20/readme.md",
      note: "Each day's subject comes from keywords in its title (or the opening of its explanation, for bare catalogue names), so a few days are misfiled. The last quarter ends on 23 December 2025. Built by stories/apod-subjects/build.py." },
  },
  timeline: {
    name: "Project Mercury",
    // built by stories/project-mercury/build.py from the user's NASA document; photos are NASA's, inline
    data: [["Date", "Flight", "Who flew", "Outcome", "Type", "Photo", "Rocket", "Launch site", "Flight time", "Peak altitude", "Seconds in flight", "What happened"], ["1959-04-09", "Mercury Seven named", "America's first astronauts", "Milestone", "Milestone", "", "", "", "", "", "", "First public appearance of the seven astronauts, April 1959."], ["1959-08-21", "Little Joe 1 (LJ-1)", "Uncrewed test", "Failure", "Uncrewed", "", "Little Joe", "Wallops Island", "20 s", "0.4 miles", 20, "Max Q abort and escape test. The mission failed to meet its objectives."], ["1959-09-09", "Big Joe 1 (BJ-1)", "Uncrewed test", "Partial success", "Uncrewed", "data:image/jpeg;base64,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", "Atlas 10-D (Big Joe)", "LC-14", "13 min", "95 miles", 780, "Test of ablation heatshield. The spacecraft test was successful, Launch Vehicle was a failure. The two outboard engines had not separated from the centerline sustainer engine after their fuel was exhausted. The added weight of the booster engines retarded velocity by 3000 feet per second and the capsule separated from the boost"], ["1959-10-04", "Little Joe 6 (LJ-6)", "Uncrewed test", "Partial success", "Uncrewed", "", "Little Joe", "", "5 min 10 s", "37 miles", 310, "Test capsule aerodynamics and integrity. The mission was listed as partially successful."], ["1959-11-04", "Little Joe 1A (LJ-1A)", "Uncrewed test", "Partial success", "Uncrewed", "", "Little Joe", "Wallops Island", "8 min 11 s", "9 miles", 491, "Max Q abort and Escape Test. The mission was listed as a partial success."], ["1959-12-04", "Little Joe 2 (LJ-2)", "Sam (monkey)", "Success", "Animal", "", "Little Joe", "Wallops Island", "11 min 6 s", "53 miles", 666, "Primate escape at high altitude. Mission was successful. Weightless time 3 minutes, 13 seconds."], ["1960-01-21", "Little Joe 1B (LJ-1B)", "Miss Sam (monkey)", "Success", "Animal", "data:image/jpeg;base64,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", "Little Joe", "Wallops Island", "8 min 35 s", "9 miles", 515, "Max Q abort and Escape Test. Mission was successful. Weightless time 28 seconds."], ["1960-05-09", "Beach Abort (BA-1)", "Uncrewed test", "Success", "Uncrewed", "", "Redstone", "LC-5", "1 min 16 s", "0.5 miles", 76, "Test off-the-pad escape system. Mission was successful."], ["1960-07-29", "Mercury-Atlas 1 (MA-1)", "Uncrewed test", "Failure", "Uncrewed", "", "Atlas", "LC-14", "", "8.1 miles", 0, "Qualify spacecraft and Atlas combination. Mission was listed as a failure."], ["1960-11-08", "Little Joe 5 (LJ-5)", "Uncrewed test", "Failure", "Uncrewed", "", "Little Joe", "", "2 min 22 s", "10.1 miles", 142, "Qualify MAC Spacecraft for Maxiumum Q. Mission was listed as a failure."], ["1960-11-21", "Mercury-Redstone 1 (MR-1)", "Uncrewed test", "Failure", "Uncrewed", "", "Redstone", "LC-5", "2 s", "", 2, "Qualify spacecraft/Redstone combination. Mission was as a failure."], ["1960-12-19", "Mercury-Redstone 1A (MR-1A)", "Uncrewed test", "Success", "Uncrewed", "", "Redstone", "LC-5", "15 min 45 s", "130.7 miles", 945, "Qualify systems for suborbital operations. Mission was successful. Weightless time 5 minutes 30 seconds."], ["1961-01-31", "Mercury-Redstone 2 (MR-2)", "Ham (chimpanzee)", "Partial success", "Animal", "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAcFBQYFBAcGBgYIBwcICxILCwoKCxYPEA0SGhYbGhkWGRgcICgiHB4mHhgZIzAkJiorLS4tGyIyNTEsNSgsLSz/2wBDAQcICAsJCxULCxUsHRkdLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCz/wAARCACrAKsDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwCm6/lSbOKmVSy5o2Ada+pufnyiVvLJNOCEGrHlj1pAoqeYagRqvpT9tOVaftwKlyNYwIwozShRml70CpuzRJAq/WpQlMBqQNUtmsUhypUoXgUxTUgbiouaqKFA/WplBFRA04MaVykidRT14NQK9Shsigokz+dPUVGDg1KppAiQKKcAB3pmfSgZpFEwIqYYx1qoCasrkqKllJnLJF8nWmMmOvWp0PyimMM113PO5FYgxQB608pzxSbTii4KAoApSAaAKdUNmiiR7fejHrT8UmDRcrlGgCnjmkxzT1Wk2XFDY51kmkiXO6LG7I45qYGs6yctrF8mxgPlwxBwcDB/nWhtNc1CbnFt93+bsejjKMaM0obcsX83FX/EeCTTh1qNcipBmtziJFHNSrUK1MopDsPWplNQgVKo5pASjBpwFMA4p4FIuwoHNWkX5BUCDmraqdoqGVFHKIvy01l+U1LGMrTtoPWum5xqOhWIxigjNTMlRMuKVykrCYooFBpDsJ3opM0m40Bcf1py1Hk09etBSYQyRm4lRWjLr94A/MPqKmPSuK0DVrmbxvdRPaW0cNw04WdM7pNhA/vEdB6V2prmoX5Xfuz0MY05K3ZfkJTx0poHvTxW5xIcvFSqaixT1pDJhUqmoFJqZGosCJhipBUQ61ItTYu5KnWrK/dFVl61YX7oqGXE5qJTtobINOUYWo2OM10nH0Gk8U0kU0k0ZzSGgIFJilJpMgCgY0im8ZpTSEUyLCd6g1Gee20y4ltYmmuFQ+XGqlizHgDA68kVKc0ydmWEleoZcc4/iFTN2i2jSkrzSfc8+P8Ablvf2V4+lXKS2RW/uJfLwrxzNgHAPRs4FenE85BqlezZgsFVlb/ieaojYBHCxSFVP0IHtkcVYDHjNcWDk5J3PTzCCTjbzJgcU9TxUYPSpFzXazzESDkVIOKYo4p4pFDxUiDmowKmQUDSJFqUVGoqRalspIljqyOgqvHVkDis2zRI5z+HNRPUw+7ionFbmDRAw5poHNSMuKTbSJSG96Q07BpDmgaRH3oPSnUYpjaIzUdwu+3cDg8H9RU5FWtKjV9WtlYAqZFyCMjrUVH7rLpL316mbdCOVbRUZAYNRvb+Ugj5beeN0hlOOodmAHfnmrW3pmvSRbWl1ojuYLeQMhGRGMYHQdO1ecKvrXFgnoz0swjqk/McoqVRTVFSqtd1zzVEcoqQCkUU8ClcvlFA5qdFFRqOamQVLZSiPVeKeq0gGKkUGpuVyj4xVkdBzUKCrCjgVLZaRy46U1+lTKvy1G68V0XOS2hWY5pozUjLzSYoIsJg0hFPxSGkWkR45NGKceabigYhWrujj/ic2n/XVaqY5q9o4xrFr/10FRP4Wa0176PRMhtKYgYyrdsevavMgK9LiYyaLuLFjsOSe5rzcZ7iuLCPRnoY5e8vmOAqVQKYOalVa7LnBYUCngc0BacFNIdhVqZORUarip0Wgdhy1KooVOalVKm5VhUWrCr8opqrU4TipuVY5VB8tMYVYRflpjrx0re5zJaFNhzQB7VKy80gU0ri5SPFNK1NtOKQoc0XHykO2jZUu05pQtHMNRItlTWlr9qvIrfzZYRIwXzIX2OvuD2NLsq5pUedVtzjo4NZzl7rN6cPeRvTeC4I7E7Na15GRSQf7Sc/mDxXKYr0+55s5P8AdP8AKvNQlcuGe514pXsNUVMozQqVKqV1XORREC1Iq05UqQJSuVYaq1PGtNCVKi0XHYkValVaRVNSqtTcdhyrUoHFIi1LtpXCxyqj5aY4qVV+WmOta3OexXbFIMU5k5oCUNiSDikIp+0UhUVNy7EeOaUKafspdtFxqIwLV3S0/wCJlCDwNwqtt9Kuacdl/CxIA3DNZ1HozopR95HeXH/HlJ/uH+VedBDivRLhx9ic/wCwf5VwIWuei7XOisr2GKuKlVaAKeore5hYcoqRVpFWpQtFwsASpUWkA5qVBTuKw9VqRRSLzUqipuOw5FqXApAhUAkEA9DTuKQWOWUfLTHFSAjbUbNW1zLlIitAWnbhRkYqWwSQgFBWlzRmpuyrIbijFLu5Awee9KBUtmsYpgFqzZx77mMcfeFQDrWtpNmZC0rIQrKQh7ZqJysjWnH3ji9R+LV7DcTWcFjC1usxgWRmbdtDY3V0gZWQMpyrDIPqKlb4UeGpIwpa7G45OJhnOc+lTX2k/wBk7IYtxt1ASNnbLHAHWsqbWyLmpbsqinrTBT1Fb3MrEikVIDUYFSKKLisSA1IpqICpUFMViZTUJjvvPkaO6i8s/dR4ydv4gipVFSqKQalA3F3Brlrb74itzFIzcNwV29OeM7qvlrvcdpgx2yD/AI1SuV/4qDTT/wBM5h+i1p4oQSucyo+So2WpkOUpjVVyOXQhKmlVeOafilGKTYlEbtoC0/ik61NzRRQgWl20DikYMAxD++D2qWzRIcFq7FqFzFbCCKTYvqAM1SRThfmP0FTIMsKh6rU1irPQWbTEKJcmSTz/ADTKZAfmJIxjPoKmuLy4ulRZpC4TpkVclVfsS+tZprOFjSpd7iAU8UnPWlFa3MuUcDUqmoRnNSLzTuLlJQakWolqVORRcXKSqKlWo1qRaLisU7n/AJGHTB6pN/Ja1CMGsy5B/wCEg0z2Wb/0EVqHrTTFJbHMIPlpGFSL92mNVEWGUAUtFTcdhMUU6kpXGgxQ/wBw/SlFJJ/q2+hqGzWKFTlF+lSx/eFQr91foKniAJFZtmyWpekb/RlWqfr0q0RkgdsVAqKWAI71nF2NJK5HTgKseRHwdv60wgBsCtbmVhgXmpAKQU8dKdxWACpUFMFSJ1p3CxKgqUVGtSr0ouTYoXbAeINKHOWEw/8AHa1c1j33/IxaR/22/wDQK16aYpLY/9k=", "Redstone", "LC-5", "16 min 39 s", "127 miles", 999, "Primate suborbital and auto abort. Spacecraft was successful. The launch vehicle was only partially successful."], ["1961-02-21", "Mercury-Atlas 2 (MA-2)", "Uncrewed test", "Success", "Uncrewed", "data:image/jpeg;base64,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", "Atlas", "LC-14", "17 min 56 s", "114 miles", 1076, "Qualify Mercury Atlas interfaces. The mission was successful."], ["1961-03-18", "Little Joe 5A (LJ-5A)", "Uncrewed test", "Partial success", "Uncrewed", "", "Little Joe", "", "22 min 48 s", "7.7 miles", 1368, "Max Q escape and impact test. Mission was partially successful but the test objectives were not met."], ["1961-03-24", "Mercury-BD (MR-BD)", "Uncrewed test", "Success", "Uncrewed", "", "Redstone", "LC-5", "8 min 23 s", "113.5 miles", 503, "Perfect Mercury Redstone Booster Operations. The mission was fully successful."], ["1961-04-25", "Mercury-Atlas 3 (MA-3)", "Uncrewed test", "Failure", "Uncrewed", "", "Atlas", "LC-14", "7 min 19 s", "4.5 miles", 439, "Quick test of spacecraft/Atlas orbit. The mission was listed as a failure. Forty seconds after the Atlas left the pad, the vehicle was destroyed by the Range Safety Officer. The Mercury spacecraft separated and was recovered."], ["1961-04-28", "Little Joe 5B (LJ-5B)", "Uncrewed test", "Partial success", "Uncrewed", "", "Little Joe", "Wallops Island", "5 min 25 s", "2.8 miles", 325, "Max Q escape and sequence. The spacecraft tests were successful, the launch vehicle was partially successful."], ["1961-05-05", "Freedom 7 (MR-3)", "Alan Shepard", "Success", "Astronaut", "", "Redstone", "Cape Canaveral", "15 min 28 s", "", 928, "Suborbital flight that successfully put the first American in space."], ["1961-07-21", "Liberty Bell 7 (MR-4)", "Gus Grissom", "Success", "Astronaut", "", "Redstone", "Cape Canaveral", "15 min 37 s", "", 937, "Suborbital flight, successful flight but the spacecraft sank shortly after splashdown."], ["1961-09-13", "Mercury-Atlas 4 (MA-4)", "Uncrewed test", "Partial success", "Uncrewed", "data:image/jpeg;base64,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", "Atlas", "LC-14", "1 h 49 min", "142.1 miles", 6560, "Spacecraft environmental control in orbit. The mission was partially successful."], ["1961-11-01", "Mercury-Scout 1 (MS-1)", "Uncrewed test", "Failure", "Uncrewed", "", "Scout", "", "43 s", "", 43, "Test of Mercury Scout launch configuration. Mission was listed as a failure."], ["1961-11-29", "Mercury-Atlas 5 (MA-5)", "Enos (chimpanzee)", "Success", "Animal", "", "Atlas", "LC-14", "3 h 20 min", "147.4 miles", 12059, "Primate test of Environmental Control System in Orbit. Two orbits; Enos, the orbiting chimpanzee, fared well."], ["1962-02-20", "Friendship 7 (MA-6)", "John Glenn", "Success", "Astronaut", "", "Atlas", "Cape Canaveral", "4 h 55 min", "", 17723, "Three-orbit flight that placed the first American into orbit."], ["1962-05-24", "Aurora 7 (MA-7)", "Scott Carpenter", "Success", "Astronaut", "", "Atlas", "Cape Canaveral", "4 h 56 min", "", 17765, "Confirmed the success of the Mercury-Atlas 6 by duplicating the flight."], ["1962-10-03", "Sigma 7 (MA-8)", "Wally Schirra", "Success", "Astronaut", "", "Atlas", "Cape Canaveral", "9 h 13 min", "", 33191, "Six-orbit engineering test flight."], ["1963-05-15", "Faith 7 (MA-9)", "Gordon Cooper", "Success", "Astronaut", "", "Atlas", "Cape Canaveral", "34 h 19 min", "", 123589, "The last Mercury mission; completed 22 orbits to evaluate effects of one day in space."]],
    bindings: { date: 0, label: 1, sub: 2, color: 3, feature: 4, image: 5, facts: [6, 7, 8, 9], height: 10, detail: 11 },
    settings: { kicker: "NASA Project Mercury, 1959 to 1963", title: "From 20-second hops to a day in orbit",
      subtitle: "Every Mercury launch in order: 20 uncrewed tests (six of them failures), then six astronauts. The line climbs with each flight's time in space. Scroll sideways; hover a card for the full story.",
      featureValues: "Astronaut, Milestone", heightTitle: "Time in flight", heightFormat: "seconds", storyLines: "3",
      colorOverrides: `Success: #1baf7a
Partial success: #eda100
Failure: #e34948
Milestone: #4a3aa7`,
      source: "NASA: Project Mercury Uncrewed Missions (2004); Mercury Crewed Flights Summary (2006)",
      note: "Photos: NASA. Partial success: the spacecraft worked but the rocket did not, or only some objectives were met. Peak altitude is not given for the crewed flights in the source. Launch dates for LJ-1 and LJ-5A are missing from the source pages and come from NASA's Mercury chronology (SP-4001)." },
  },
  world: {
    name: "CO2 per person, world",
    // stories/co2-per-person/build.py, from Our World in Data's CO2 dataset
    data: csv(`Country,Code,Tonnes per person
Afghanistan,AFG,0.25
Albania,ALB,1.59
Algeria,DZA,4.23
Andorra,AND,5.18
Angola,AGO,0.59
Anguilla,AIA,10.13
Antigua and Barbuda,ATG,7.09
Argentina,ARG,3.74
Armenia,ARM,2.50
Aruba,ABW,8.52
Australia,AUS,14.48
Austria,AUT,6.18
Azerbaijan,AZE,3.85
Bahamas,BHS,7.65
Bahrain,BHR,24.27
Bangladesh,BGD,0.62
Barbados,BRB,4.83
Belarus,BLR,6.16
Belgium,BEL,7.28
Belize,BLZ,1.91
Benin,BEN,0.42
Bermuda,BMU,8.51
Bhutan,BTN,2.09
Bolivia,BOL,2.31
Bonaire Sint Eustatius and Saba,BES,4.95
Bosnia and Herzegovina,BIH,6.14
Botswana,BWA,2.96
Brazil,BRA,2.28
British Virgin Islands,VGB,4.87
Brunei,BRN,26.05
Bulgaria,BGR,4.68
Burkina Faso,BFA,0.28
Burundi,BDI,0.07
Cambodia,KHM,1.24
Cameroon,CMR,0.33
Canada,CAN,13.42
Cape Verde,CPV,1.13
Central African Republic,CAF,0.07
Chad,TCD,0.14
Chile,CHL,3.98
China,CHN,8.66
Colombia,COL,1.75
Comoros,COM,0.64
Congo,COG,1.40
Cook Islands,COK,5.82
Costa Rica,CRI,1.71
Cote d'Ivoire,CIV,0.46
Croatia,HRV,4.76
Cuba,CUB,2.23
Curacao,CUW,12.34
Cyprus,CYP,5.37
Czechia,CZE,7.04
Democratic Republic of Congo,COD,0.05
Denmark,DNK,4.75
Djibouti,DJI,0.48
Dominica,DMA,2.58
Dominican Republic,DOM,2.90
East Timor,TLS,0.48
Ecuador,ECU,2.54
Egypt,EGY,2.22
El Salvador,SLV,1.42
Equatorial Guinea,GNQ,3.70
Eritrea,ERI,0.21
Estonia,EST,6.11
Eswatini,SWZ,0.84
Ethiopia,ETH,0.14
Faroe Islands,FRO,13.09
Fiji,FJI,1.56
Finland,FIN,5.30
France,FRA,3.97
French Polynesia,PYF,3.27
Gabon,GAB,2.13
Gambia,GMB,0.29
Georgia,GEO,3.10
Germany,DEU,6.77
Ghana,GHA,0.61
Greece,GRC,5.31
Greenland,GRL,11.08
Grenada,GRD,3.22
Guatemala,GTM,1.08
Guinea,GIN,0.27
Guinea-Bissau,GNB,0.15
Guyana,GUY,5.43
Haiti,HTI,0.25
Honduras,HND,1.19
Hong Kong,HKG,4.49
Hungary,HUN,4.14
Iceland,ISL,9.67
India,IND,2.20
Indonesia,IDN,2.87
Iran,IRN,8.66
Iraq,IRQ,5.07
Ireland,IRL,6.34
Israel,ISR,5.61
Italy,ITA,5.09
Jamaica,JAM,2.96
Japan,JPN,7.77
Jordan,JOR,2.01
Kazakhstan,KAZ,13.94
Kenya,KEN,0.38
Kiribati,KIR,0.54
Kuwait,KWT,26.25
Kyrgyzstan,KGZ,1.64
Laos,LAO,3.14
Latvia,LVA,3.45
Lebanon,LBN,2.70
Lesotho,LSO,1.10
Liberia,LBR,0.15
Libya,LBY,8.84
Liechtenstein,LIE,3.30
Lithuania,LTU,4.39
Luxembourg,LUX,10.46
Macao,MAC,1.47
Madagascar,MDG,0.14
Malawi,MWI,0.09
Malaysia,MYS,8.16
Maldives,MDV,4.37
Mali,MLI,0.28
Malta,MLT,3.20
Marshall Islands,MHL,4.11
Mauritania,MRT,1.01
Mauritius,MUS,3.68
Mexico,MEX,3.52
Micronesia (country),FSM,1.33
Moldova,MDA,1.75
Mongolia,MNG,12.86
Montenegro,MNE,3.72
Montserrat,MSR,6.02
Morocco,MAR,1.81
Mozambique,MOZ,0.25
Myanmar,MMR,0.58
Namibia,NAM,1.15
Nauru,NRU,5.13
Nepal,NPL,0.63
Netherlands,NLD,6.30
New Caledonia,NCL,18.06
New Zealand,NZL,6.23
Nicaragua,NIC,0.81
Niger,NER,0.12
Nigeria,NGA,0.58
Niue,NIU,4.14
North Korea,PRK,2.36
North Macedonia,MKD,3.63
Norway,NOR,6.67
Oman,OMN,15.65
Pakistan,PAK,0.72
Palau,PLW,12.76
Palestine,PSE,0.87
Panama,PAN,2.81
Papua New Guinea,PNG,0.79
Paraguay,PRY,1.15
Peru,PER,2.05
Philippines,PHL,1.51
Poland,POL,7.08
Portugal,PRT,3.41
Qatar,QAT,41.27
Romania,ROU,3.60
Russia,RUS,12.29
Rwanda,RWA,0.14
Saint Helena,SHN,2.17
Saint Kitts and Nevis,KNA,5.54
Saint Lucia,LCA,2.99
Saint Pierre and Miquelon,SPM,9.79
Saint Vincent and the Grenadines,VCT,2.54
Samoa,WSM,1.13
Sao Tome and Principe,STP,0.60
Saudi Arabia,SAU,20.38
Senegal,SEN,0.76
Serbia,SRB,6.24
Seychelles,SYC,5.00
Sierra Leone,SLE,0.17
Singapore,SGP,9.24
Sint Maarten (Dutch part),SXM,16.55
Slovakia,SVK,5.28
Slovenia,SVN,6.02
Solomon Islands,SLB,0.36
Somalia,SOM,0.07
South Africa,ZAF,6.87
South Korea,KOR,11.29
South Sudan,SSD,0.14
Spain,ESP,4.60
Sri Lanka,LKA,0.90
Sudan,SDN,0.35
Suriname,SUR,4.71
Sweden,SWE,3.59
Switzerland,CHE,3.60
Syria,SYR,1.29
Taiwan,TWN,11.30
Tajikistan,TJK,1.01
Tanzania,TZA,0.29
Thailand,THA,3.74
Togo,TGO,0.33
Tonga,TON,1.46
Trinidad and Tobago,TTO,22.93
Tunisia,TUN,2.66
Turkey,TUR,5.87
Turkmenistan,TKM,10.81
Turks and Caicos Islands,TCA,8.14
Tuvalu,TUV,1.18
Uganda,UGA,0.13
Ukraine,UKR,3.76
United Arab Emirates,ARE,20.13
United Kingdom,GBR,4.53
United States,USA,14.20
Uruguay,URY,2.35
Uzbekistan,UZB,3.83
Vanuatu,VUT,0.60
Venezuela,VEN,4.08
Vietnam,VNM,3.67
Wallis and Futuna,WLF,2.70
Yemen,YEM,0.25
Zambia,ZMB,0.56
Zimbabwe,ZWE,0.82`),
    bindings: { label: 0, value: 2, filter: null },
    settings: { title: "The Gulf states emit the most CO2 per person", subtitle: "Tonnes of CO2 per person from fossil fuels and industry, 2024",
      steps: "custom", breaks: "1; 2; 5; 10; 15", hue: "ylorrd", decimals: "1", legendTitle: "Tonnes per person", highlight: "",
      source: "Our World in Data, from the Global Carbon Budget (CC BY 4.0)", sourceUrl: "https://github.com/owid/co2-data",
      note: "Emissions produced within each country, not counting land use or imported goods. Built by stories/co2-per-person/build.py." },
  },
  heatmap: {
    name: "CO2 per person by year, G20",
    // stories/co2-per-person/build.py (co2_per_person_g20_by_year.csv, one column per year)
    data: csv(`Country,2000,2001,2002,2003,2004,2005,2006,2007,2008,2009,2010,2011,2012,2013,2014,2015,2016,2017,2018,2019,2020,2021,2022,2023,2024
Argentina,3.85,3.59,3.29,3.50,4.05,4.12,4.40,4.34,4.64,4.37,4.51,4.55,4.55,4.45,4.38,4.41,4.33,4.22,4.09,4.01,3.64,4.20,4.05,3.92,3.74
Australia,18.29,18.47,18.50,18.71,19.06,18.98,19.01,19.04,18.92,18.68,18.29,17.97,17.72,17.12,16.64,16.73,16.84,16.72,16.51,16.28,15.48,14.97,14.66,14.53,14.48
Brazil,1.96,1.96,1.95,1.91,1.98,1.97,1.98,2.07,2.17,2.03,2.27,2.37,2.53,2.68,2.78,2.62,2.42,2.43,2.31,2.30,2.15,2.37,2.28,2.29,2.28
Canada,18.34,17.91,17.89,18.25,17.93,17.58,17.29,17.83,17.17,16.00,16.21,16.29,16.09,16.11,15.85,15.65,15.23,15.39,15.42,15.32,13.73,13.98,14.11,13.88,13.42
China,2.87,2.91,3.19,3.73,4.00,4.49,4.92,5.26,5.62,5.87,6.37,7.00,7.13,7.21,7.19,7.06,6.94,7.08,7.29,7.53,7.64,7.91,8.22,8.56,8.66
France,6.85,6.87,6.75,6.80,6.77,6.76,6.55,6.35,6.21,5.88,5.95,5.57,5.59,5.59,5.07,5.12,5.16,5.18,4.93,4.81,4.27,4.65,4.46,4.07,3.97
Germany,10.99,11.17,10.95,10.89,10.68,10.58,10.85,10.41,10.56,9.76,10.23,9.95,10.06,10.26,9.74,9.76,9.64,9.44,9.10,8.48,7.74,8.10,7.94,7.02,6.77
India,0.93,0.93,0.94,0.96,1.00,1.03,1.10,1.17,1.23,1.32,1.35,1.40,1.51,1.54,1.64,1.68,1.75,1.78,1.89,1.88,1.73,1.89,1.99,2.13,2.20
Indonesia,1.30,1.45,1.39,1.51,1.50,1.50,1.48,1.64,1.52,1.64,1.81,2.01,2.04,1.93,1.92,2.10,2.07,2.14,2.25,2.44,2.27,2.29,2.72,2.71,2.87
Italy,8.20,8.20,8.31,8.57,8.61,8.57,8.44,8.29,8.03,7.08,7.24,7.02,6.67,6.09,5.76,5.96,5.92,5.84,5.79,5.65,5.05,5.62,5.71,5.25,5.09
Japan,9.92,9.79,10.01,10.06,10.01,10.06,9.87,10.14,9.59,9.05,9.45,9.85,10.18,10.27,9.89,9.59,9.44,9.32,8.97,8.70,8.21,8.42,8.24,7.93,7.77
South Korea,9.41,9.69,10.06,10.21,10.30,10.42,10.49,10.83,11.02,11.08,12.19,12.69,12.66,12.67,12.45,12.44,12.44,12.71,12.98,12.48,11.52,11.88,11.72,11.38,11.29
Mexico,3.97,4.07,4.04,4.23,4.20,4.38,4.42,4.35,4.29,4.11,4.02,4.19,4.29,4.19,4.04,3.96,3.92,3.76,3.76,3.72,3.38,3.50,3.53,3.53,3.52
Russia,10.09,10.39,10.34,10.56,10.64,10.82,11.27,11.29,11.49,10.74,11.35,11.70,11.78,11.32,11.30,11.25,11.18,11.36,11.68,11.63,11.15,11.48,11.51,11.92,12.29
Saudi Arabia,19.14,19.03,19.37,18.70,20.73,20.05,20.74,18.93,20.16,20.81,22.09,20.69,22.38,20.81,20.18,20.84,20.87,20.94,21.48,23.25,21.09,22.20,20.73,20.36,20.38
South Africa,8.02,7.81,7.42,8.34,9.17,8.41,8.94,9.20,9.68,9.17,8.93,8.95,8.58,8.34,8.66,8.06,7.98,7.63,7.74,7.90,7.19,7.14,6.87,6.91,6.87
Turkey,3.56,3.27,3.35,3.54,3.61,3.86,4.08,4.47,4.37,4.40,4.34,4.64,4.77,4.59,4.71,4.84,4.97,5.18,5.02,4.76,4.84,5.28,5.09,5.58,5.87
United Kingdom,9.63,9.75,9.41,9.56,9.53,9.41,9.30,9.09,8.79,7.91,8.12,7.40,7.62,7.42,6.76,6.46,6.06,5.84,5.69,5.43,4.84,5.06,4.56,4.48,4.53
United States,21.40,20.77,20.72,20.72,20.87,20.72,20.24,20.28,19.41,17.81,18.23,17.63,16.81,17.10,17.12,16.46,15.94,15.64,16.00,15.50,13.82,14.76,14.80,14.32,14.20`),
    bindings: { label: 0, values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25], series: null, filter: null },
    settings: { title: "Emissions per person fell in the US, UK and Germany, and rose in China", subtitle: "Tonnes of CO2 per person from fossil fuels and industry, 2000 to 2024",
      sort: "last", hue: "ylorrd", steps: "custom", breaks: "2; 5; 10; 15", decimals: "0", legendTitle: "Tonnes per person", colEvery: "0",
      source: "Our World in Data, from the Global Carbon Budget (CC BY 4.0)", sourceUrl: "https://github.com/owid/co2-data",
      note: "Rows are sorted by 2024. Emissions produced within each country, not counting land use or imported goods. The EU, a G20 member, is left out. Built by stories/co2-per-person/build.py." },
  },
  waterfall: {
    name: "Where 100 grain calories go",
    // stories/crop-to-plate/grain_100_calories.csv (FAOSTAT Food Balance Sheets, 2023), as steps from the harvest
    data: csv(`Step,Calories
Grain harvested,100
"Fed to animals, not returned",-32.8
Fuel and industry,-9.2
Kept as seed,-2.3
Lost in storage and transport,-4.6
"Wasted in shops, restaurants and homes",-9.7`),
    bindings: { label: 0, value: 1, filter: null },
    settings: { title: "Of every 100 calories of grain grown, 41 are eaten", subtitle: "The world's cereals in 2023, followed from the field to the plate, in calories",
      totalLabel: "Eaten", decimals: "1", axisLabels: false, grid: false,
      source: "FAOSTAT Food Balance Sheets, 2023; Cassidy et al. 2013; UNEP Food Waste Index 2024", sourceUrl: "https://www.fao.org/faostat/en/#data/FBS",
      note: "Feed counts what does not come back as meat, milk and eggs (about 12% does). Waste is the share of food reaching shops and homes that is thrown away. Built by stories/crop-to-plate/build.py." },
  },
  histogram: {
    name: "CO2 per person, every country",
    data: CO2_REGIONS(),
    bindings: { value: 2, group: null, label: 0, count: null, filter: null },
    settings: { title: "Most countries emit under 5 tonnes of CO2 per person", subtitle: "Countries by tonnes of CO2 per person from fossil fuels and industry, 2024",
      bins: "width", binWidth: "2", binFrom: "0", xTitle: "Tonnes per person", yTitle: "Number of countries", decimals: "0", ...CO2_SOURCE,
      note: "Hover a bar to see its countries. Emissions produced within each country, not counting land use or imported goods. Built by stories/co2-per-person/build.py." },
  },
  box: {
    name: "CO2 per person by region",
    data: CO2_REGIONS(),
    bindings: { value: 2, group: 1, label: 0, count: null, filter: null },
    settings: { title: "North America emits the most per person; Africa the least", subtitle: "Tonnes of CO2 per person from fossil fuels and industry, 2024: the box holds the middle half of each region's countries",
      xTitle: "Tonnes per person", decimals: "1", ...CO2_SOURCE,
      note: "Dots are countries beyond the whiskers (more than one and a half boxes from the box), such as Qatar. North America here is the United States, Canada, Greenland, Bermuda and Saint Pierre and Miquelon. Built by stories/co2-per-person/build.py." },
  },
  beeswarm: {
    name: "CO2 per person, country by country",
    data: CO2_REGIONS(),
    bindings: { value: 2, group: 1, color: null, label: 0, size: null, filter: null },
    settings: { title: "Every country's CO2 per person, by region", subtitle: "Tonnes of CO2 per person from fossil fuels and industry, 2024 (log scale: each step is ten times the last)",
      logX: true, names: "extremes", xTitle: "Tonnes per person", decimals: "1", ...CO2_SOURCE,
      note: "Each dot is a country; the line is the region's median. Built by stories/co2-per-person/build.py." },
  },
  bump: {
    name: "G20 ranked by CO2 per person",
    data: null,   // the heatmap's table (one column per year), set below
    bindings: { label: 0, values: [1, 5, 9, 13, 17, 21, 25], series: null, filter: null },
    settings: { title: "China climbed the G20 ranking of CO2 per person; the UK and France fell", subtitle: "G20 countries ranked by tonnes of CO2 per person from fossil fuels and industry (1 = most), every four years",
      topN: 12, palette: "extended", ...CO2_SOURCE, source: "Our World in Data, from the Global Carbon Budget (CC BY 4.0)",
      note: "Ranks among the 19 G20 countries (the EU, a member, is left out); the top 12 are shown and lines leave at the bottom when a country drops out. Built by stories/co2-per-person/build.py." },
  },
  range: {
    name: "The spread of CO2 per person in the G20",
    data: csv(`Year,Lowest,25%,Median,75%,Highest
2000,0.93,3.71,8.20,10.54,21.40
2001,0.93,3.43,8.20,10.78,20.77
2002,0.94,3.32,8.31,10.64,20.72
2003,0.96,3.64,8.57,10.72,20.72
2004,1.00,4.03,9.17,10.66,20.87
2005,1.03,4.25,8.57,10.70,20.72
2006,1.10,4.41,8.94,11.06,20.74
2007,1.17,4.41,9.09,11.06,20.28
2008,1.23,4.50,8.79,11.25,20.16
2009,1.32,4.38,7.91,10.91,20.81
2010,1.35,4.43,8.12,11.77,22.09
2011,1.40,4.59,7.40,12.19,20.69
2012,1.51,4.66,7.62,12.22,22.38
2013,1.54,4.52,7.42,12.00,20.81
2014,1.64,4.54,7.19,11.88,20.18
2015,1.68,4.63,7.06,11.85,20.84
2016,1.75,4.65,6.94,11.81,20.87
2017,1.78,4.70,7.08,12.04,20.94
2018,1.89,4.51,7.29,12.33,21.48
2019,1.88,4.39,7.53,12.06,23.25
2020,1.73,3.96,7.19,11.34,21.09
2021,1.89,4.42,7.14,11.68,22.20
2022,1.99,4.25,6.87,11.61,20.73
2023,2.13,3.99,6.91,11.65,20.36
2024,2.20,3.86,6.77,11.79,20.38`),
    bindings: { x: 0, low: 2, high: 4, mid: 3, low2: 1, high2: 5 },
    settings: { title: "The typical G20 country emits less CO2 per person than in 2000", subtitle: "Tonnes of CO2 per person from fossil fuels and industry: the median G20 country, the middle half (dark band) and the full range (pale band)",
      decimals: "1", yTitle: "Tonnes per person", source: "Our World in Data, from the Global Carbon Budget (CC BY 4.0)", sourceUrl: "https://github.com/owid/co2-data",
      note: "Each year's quarter marks and median across the 19 G20 countries (the EU is left out). The highest is the United States until 2007 (Saudi Arabia in 2006) and Saudi Arabia every year since 2008; the lowest is always India. Built by stories/co2-per-person/build.py." },
  },
  dot: {
    name: "CO2 per person, G20",
    // stories/co2-per-person/build.py, from Our World in Data's CO2 dataset
    data: csv(`Country,2000,2024
Argentina,3.85,3.74
Australia,18.29,14.48
Brazil,1.96,2.28
Canada,18.34,13.42
China,2.87,8.66
France,6.85,3.97
Germany,10.99,6.77
India,0.93,2.20
Indonesia,1.30,2.87
Italy,8.20,5.09
Japan,9.92,7.77
South Korea,9.41,11.29
Mexico,3.97,3.52
Russia,10.09,12.29
Saudi Arabia,19.14,20.38
South Africa,8.02,6.87
Turkey,3.56,5.87
United Kingdom,9.63,4.53
United States,21.40,14.20`),
    bindings: { label: 0, values: [1, 2], series: null, filter: null },
    settings: { title: "China now emits more CO2 per person than Germany or Japan", subtitle: "Tonnes of CO2 per person from fossil fuels and industry, 2000 and 2024",
      connect: "arrow", change: "diff", decimals: "1",
      source: "Our World in Data, from the Global Carbon Budget (CC BY 4.0)", sourceUrl: "https://github.com/owid/co2-data",
      note: "Emissions produced within each country, not counting land use or imported goods. The EU, a G20 member, is left out. Built by stories/co2-per-person/build.py." },
  },
  slope: {
    name: "What APOD shows, 2007 and 2025",
    // shares of each year's pictures, from stories/apod-subjects/apod_subjects_yearly.csv (363 days in 2007, 338 in 2025)
    data: csv(`Subject,2007,2025
Comets & meteors,9.4,11.2
Planets,18.7,17.5
Earth & sky,10.7,9.2
Sun & Moon,12.1,13.6
Nebulae,16.5,18.6
Stars & clusters,6.1,5.6
Galaxies,14.0,15.4
Spaceflight,3.9,3.0
Other,8.5,5.9`),
    bindings: { label: 0, values: [1, 2], series: null, filter: null },
    settings: { title: "Nebulae, galaxies and comets got more of NASA's picture of the day", subtitle: "Share of Astronomy Picture of the Day images by subject, %", suffix: "%", decimals: "1",
      source: "NASA APOD archive via TidyTuesday 2026-01-20 ({astropic}, Erin Grand)", sourceUrl: "https://github.com/rfordatascience/tidytuesday/blob/main/data/2026/2026-01-20/readme.md",
      note: "Subjects come from keywords in each day's title, so a few days are misfiled. 2025 has 338 pictures (the archive ends on 23 December, with some gaps), 2007 has 363. Built by stories/apod-subjects/build.py." },
  },
};

SAMPLES.bump.data = SAMPLES.heatmap.data;

// ---- the Canvas pictures as Preview charts (Pictures in the template list): real data from the other samples and
// from datasets/ (drone trade: UN Comtrade, HS 8806, built by stories/drone-trade/build.py)
const DRONE_SOURCE = { source: "UN Comtrade, customs records of HS 8806 (unmanned aircraft)", sourceUrl: "https://comtradeplus.un.org/" };
const MERCURY_SOURCE = { source: "NASA: Project Mercury Uncrewed Missions (2004); Mercury Crewed Flights Summary (2006)" };
const APOD_SOURCE = { source: SAMPLES.stream.settings.source, sourceUrl: SAMPLES.stream.settings.sourceUrl };
const GRAIN_SOURCE = { source: SAMPLES.waterfall.settings.source, sourceUrl: SAMPLES.waterfall.settings.sourceUrl };
const MERCURY_COLOURS = "Success: #1baf7a\nPartial success: #eda100\nFailure: #e34948";
// the Mercury launches (the timeline sample without its milestone), with only the columns asked for
const mercury = cols => { const d = SAMPLES.timeline.data, h = d[0], ix = cols.map(c => h.indexOf(c)); return [cols, ...d.slice(1).filter(r => r[h.indexOf("Outcome")] !== "Milestone").map(r => ix.map(i => r[i]))]; };
const mercuryOutcomes = () => { const m = mercury(["Outcome"]).slice(1), n = o => m.filter(r => r[0] === o).length; return [["Outcome", "Launches"], ...["Success", "Partial success", "Failure"].map(o => [o, String(n(o))])]; };
// grain calories left after each step from the field (the waterfall sample's losses, added up)
const GRAIN_SHORT = ["Harvested", "− animal feed", "− fuel, industry", "− seed", "− losses", "− waste"];
const grainLeft = () => { let left = 0; return [["Step", "Calories left"], ...SAMPLES.waterfall.data.slice(1).map(([, v], i) => { left += +v; return [GRAIN_SHORT[i], String(+left.toFixed(1))]; })]; };
Object.assign(SAMPLES, {
  pictogram: {
    name: "World drone exports by year",
    data: csv(`Year,World exports
2022,2798.99
2023,4259.02
2024,5792.97`),
    bindings: { label: 0, value: 1, filter: null },
    settings: { title: "World drone exports more than doubled in two years", subtitle: "Exports of unmanned aircraft by every reporting country, million US$",
      pic: { icon: "note", unit: 1000, unitLabel: "million US$", colorBy: "one" }, ...DRONE_SOURCE,
      note: "Countries reporting rose from 71 in 2022 to 106 in 2024; the 63 that reported every year show the same rise. Built by stories/drone-trade/build.py." },
  },
  fillup: {
    name: "Where grain calories end up",
    data: csv(`End,Calories
Eaten,41.4
"Fed to animals, not returned",32.8
"Wasted in shops, restaurants and homes",9.7
Fuel and industry,9.2
Lost in storage and transport,4.6
Kept as seed,2.3`),
    bindings: { label: 0, value: 1, filter: null },
    settings: { title: "Of every 100 calories of grain grown, 41 are eaten", subtitle: "The world's cereals in 2023, followed from the field to the plate",
      row: "Eaten", max: 100, pic: { icon: "bowl", label: "of grain calories are eaten" }, suffix: "%", decimals: "0", ...GRAIN_SOURCE,
      note: "The same figures as the waterfall sample. Built by stories/crop-to-plate/build.py." },
  },
  sizes: {
    name: "CO2 per person, four countries",
    data: (() => { const d = CO2_REGIONS(), want = ["India", "China", "Germany", "United States"]; return [["Country", "Tonnes per person"], ...want.map(c => { const r = d.find(x => x[0] === c); return [c, r ? r[2] : ""]; })]; })(),
    bindings: { label: 0, value: 1, filter: null },
    settings: { title: "An American emits over six times as much CO2 as an Indian", subtitle: "CO2 per person from fossil fuels and industry, 2024, tonnes: each cloud's area is to scale",
      pic: { icon: "smoke", times: true }, decimals: "1", ...CO2_SOURCE, note: "Built by stories/co2-per-person/build.py." },
  },
  bubbles: {
    name: "Drone importers, 2024",
    data: csv(`Country,Imports
Hong Kong,1447.31
Ukraine,1286.32
United States,480.5
Netherlands,388.62
Poland,291.34
Germany,272.12
Romania,254.3
Denmark,225.22
United Kingdom,160.93
Canada,115.28`),
    bindings: { label: 0, value: 1, filter: null },
    settings: { title: "Hong Kong and Ukraine bought the most drones in 2024", subtitle: "Imports of unmanned aircraft, million US$, the ten largest buyers",
      prefix: "$", suffix: "m", decimals: "0", ...DRONE_SOURCE, note: "Hong Kong and the Netherlands are trading hubs: much of what they buy is sent on. Built by stories/drone-trade/build.py." },
  },
  waffle: {
    name: "Mercury launches by outcome",
    data: mercuryOutcomes(),
    bindings: { label: 0, value: 1, filter: null },
    settings: { title: "Half of Project Mercury's 26 launches fully succeeded", subtitle: "Every launch of the programme, 1959 to 1963: each square is one hundredth of them",
      colorOverrides: MERCURY_COLOURS, ...MERCURY_SOURCE, note: "Partial success: the spacecraft worked but the rocket did not, or only some objectives were met." },
  },
  radial: {
    name: "What APOD shows, 2007 to 2025",
    data: (() => { const d = SAMPLES.stream.data, h = d[0]; return [["Subject", "Days"], ...h.slice(1).map((s, i) => [s, String(d.slice(1).reduce((a, r) => a + (+r[i + 1] || 0), 0))])]; })(),
    bindings: { label: 0, value: 1, filter: null },
    settings: { title: "Galaxies, nebulae and planets fill NASA's picture of the day", subtitle: "Days that Astronomy Picture of the Day featured each subject, 2007 to 2025",
      pic: { center: "APOD, 2007–2025" }, suffix: " days", decimals: "0", ...APOD_SOURCE, note: "Subjects come from keywords in each day's title, so a few days are misfiled. Built by stories/apod-subjects/build.py." },
  },
  bignumber: {
    name: "World drone exports, 2024",
    data: csv(`Year,World exports
2022,2798.99
2023,4259.02
2024,5792.97`),
    bindings: { label: 0, value: 1, filter: null },
    settings: { title: "Drones worth almost $5.8 billion crossed borders in 2024", row: "2024", pic: { label: "of drones exported in 2024" }, prefix: "$", suffix: " million", decimals: "0", ...DRONE_SOURCE,
      note: "Exports of unmanned aircraft by the 106 countries that reported. Built by stories/drone-trade/build.py." },
  },
  dial: {
    name: "China's share of drone exports",
    data: csv(`Country,Share of world (%)
China,37.34
Hong Kong,19.51
Poland,9.5
Netherlands,5.94
United States,5.33`),
    bindings: { label: 0, value: 1, filter: null },
    settings: { title: "Over a third of the world's drone exports come from China", row: "China", pic: { label: "of world drone exports, 2024", ticks: true }, suffix: "%", decimals: "1", ...DRONE_SOURCE,
      note: "Hong Kong, a trading hub that partly re-exports, adds another 19.5%. Built by stories/drone-trade/build.py." },
  },
  milestones: {
    name: "Mercury's astronauts",
    data: (() => { const d = mercury(["Date", "Flight", "Who flew", "Type", "Flight time"]); return [["When", "Flight"], ...d.slice(1).filter(r => r[3] === "Astronaut").map(r => [new Date(r[0] + "T12:00:00Z").toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }), `${r[2]}: ${r[4]}`])]; })(),
    bindings: { label: 0, value: 1, filter: null },
    settings: { title: "Six astronauts, from a 15-minute hop to more than a day in orbit", subtitle: "The crewed flights of Project Mercury, 1961 to 1963", ...MERCURY_SOURCE },
  },
  process: {
    name: "Grain calories, field to plate",
    data: grainLeft(),
    bindings: { label: 0, value: 1, filter: null },
    settings: { title: "From 100 grain calories grown to 41 eaten", subtitle: "The world's cereals in 2023: calories left after each step (feed counts what does not come back as meat, milk and eggs)", pic: { colorBy: "one" }, decimals: "1", ...GRAIN_SOURCE,
      note: "The same figures as the waterfall sample. Built by stories/crop-to-plate/build.py." },
  },
  dataart: {
    name: "Mercury launches as flowers",
    data: mercury(["Flight", "Date", "Who flew", "Outcome", "Seconds in flight"]),
    bindings: { label: 0, filter: null },
    settings: { title: "Every Mercury launch, a flower as tall as its time in flight", subtitle: "Project Mercury, 1959 to 1963 (stem length on a log scale: each step is ten times the last)",
      colorOverrides: MERCURY_COLOURS, ...MERCURY_SOURCE,
      // the Canvas's "Flower timeline": a flower per launch, along the dates, its stem as long as its time in flight
      pic: { layout: "line", labels: "top", labelN: 5, horizon: true, sway: true, shadow: true, lenTitle: "Time in flight", enc: { pos: "Date", color: "Outcome" },
        // every stem's top ends the same distance to the side (a taller stem leans less), so stems don't cross
        parts: [{ type: "stem", shape: "curved", taper: true, tilt: "reach", reach: 18, vary: 6, bend: 0.6, width: { v: 1.8 }, length: { col: "Seconds in flight", min: 0.08, max: 1, scale: "log" } },
          { type: "leaf" }, { type: "petals", count: { v: 6 }, size: { v: 12 } }, { type: "shape", size: { v: 3.2 }, color: { mode: "mix", v: "#000000", amt: 0.6 } }] } },
  },
  // data art
  weave: {
    name: "G20 ranks of CO2 per person, woven",
    data: (() => { const keep = [0, 1, 5, 9, 13, 17, 21, 25]; return SAMPLES.heatmap.data.map(r => keep.map(i => r[i])); })(),
    bindings: { label: 0, values: [1, 2, 3, 4, 5, 6, 7], filter: null },
    settings: { title: "China climbed from 16th to 7th in CO2 per person among the G20; the UK fell from 8th to 13th",
      subtitle: "G20 countries ranked by tonnes of CO2 per person from fossil fuels and industry, every four years (top: most). A thicker thread emitted more in 2000.",
      ...CO2_SOURCE, source: "Our World in Data, from the Global Carbon Budget (CC BY 4.0)", pic: { lit: "China, United Kingdom" },
      note: "Ranks among the 19 G20 countries (the EU, a member, is left out). Built by stories/co2-per-person/build.py." },
  },
  rings: {
    name: "G20 CO2 per person, as tree rings",
    data: (() => { const g20 = new Set(["Argentina", "Australia", "Brazil", "Canada", "China", "France", "Germany", "India", "Indonesia", "Italy", "Japan", "South Korea", "Mexico", "Russia", "Saudi Arabia", "South Africa", "Turkey", "United Kingdom", "United States"]);
      return [["Country", "Tonnes per person", "Region"], ...CO2_REGIONS().slice(1).filter(r => g20.has(r[0])).map(r => [r[0], r[2], r[1]]).sort((a, b) => b[1] - a[1])]; })(),
    bindings: { label: 0, value: 1, color: 2, filter: null },
    settings: { title: "A ring for every tonne: Saudi Arabia's slice is twenty rings thick, India's two",
      subtitle: "G20 countries, CO2 per person from fossil fuels and industry, 2024: one ring for each tonne", suffix: " t", decimals: "1", pic: { unit: 1 },
      ...CO2_SOURCE, note: "The EU, a G20 member, is left out. Built by stories/co2-per-person/build.py." },
  },
  orbit: {
    name: "Project Mercury, flight by flight",
    // each flight's short code (MR-3), from the brackets of its name
    data: (() => { const m = mercury(["Flight", "Seconds in flight", "Peak altitude", "Outcome", "Date", "Who flew"]); return [["Code", ...m[0]], ...m.slice(1).map(r => [(/\(([^)]+)\)/.exec(r[0]) || [0, r[0]])[1], ...r])]; })(),
    bindings: { label: 0, value: 2, height: 3, color: 4, filter: null },
    settings: { title: "Project Mercury went from 15-minute hops to 22 orbits in two years",
      subtitle: "Every launch, 1959 to 1963: a hop as high as it flew, or a loop round the Earth for every 90 minutes in flight (about one orbit)",
      colorOverrides: MERCURY_COLOURS, ...MERCURY_SOURCE, pic: { loopEvery: 5400, loopName: "orbit", dashOn: "Failure", subCol: "Date" },
      note: "Failures are dashed. Hop heights are on a square-root scale, so the low ones show. Built from the Mercury timeline sample." },
  },
  strata: {
    name: "What APOD shows, as rock",
    data: SAMPLES.stream.data,
    bindings: { label: 0, values: [1, 2, 3, 4, 5, 6, 7, 8, 9], filter: null },
    settings: { title: "Nebulae and galaxies took a wider share of NASA's picture of the day",
      subtitle: "Astronomy Picture of the Day, each quarter from 2007 to 2025 (oldest at the bottom): every subject a vein as wide as its share of the days",
      ...APOD_SOURCE, note: "Subjects come from keywords in each day's title, so a few days are misfiled. Built by stories/apod-subjects/build.py." },
  },
  land: {
    name: "G20 CO2 per person, as land",
    data: SAMPLES.heatmap.data,
    bindings: { label: 0, values: SAMPLES.heatmap.data[0].slice(1).map((_, i) => i + 1), filter: null },
    settings: { title: "Saudi Arabia's ridge stays high while the ground under the UK and the US sinks",
      subtitle: "G20 CO2 per person from fossil fuels and industry, 2000 to 2024, as contours: a line every tonne, a heavier one every five", suffix: " t", decimals: "1",
      pic: { step: 1, heavy: 5, sort: "last" }, ...CO2_SOURCE, source: "Our World in Data, from the Global Carbon Budget (CC BY 4.0)",
      note: "Rows sorted by 2024. The ground between rows and years is eased for the shape of the hills; the contours run through the measured values. Built by stories/co2-per-person/build.py." },
  },
  sieve: {
    name: "Where grain calories go, through a sieve",
    data: SAMPLES.waterfall.data,
    bindings: { label: 0, value: 1, filter: null },
    settings: { title: "Of 100 calories of grain harvested, 41 reach a plate", subtitle: "Where the world's harvested grain calories go: at each step some fall out",
      decimals: "1", pic: { unit: 1, startLabel: "calories harvested", endLabel: "reach a plate" }, source: SAMPLES.waterfall.settings.source, sourceUrl: SAMPLES.waterfall.settings.sourceUrl,
      note: "One grain is one calorie (rounded). Built by stories/crop-to-plate/build.py." },
  },
  morph: {
    name: "CO2 per person, regrouped",
    data: CO2_REGIONS(),
    bindings: { label: 0, count: null, filter: null },
    settings: { title: "How CO2 per person splits the world", subtitle: "Fossil fuels and industry, 2024, one dot per country or territory. Use the steps to move the dots.",
      ...CO2_SOURCE,
      pic: { unitLabel: "one country or territory", stages: [{ layout: "grid", caption: "{all} countries and territories" },
        { layout: "columns", group: "Region", color: "Region", caption: "Grouped by region" },
        { layout: "line", x: "Tonnes per person", log: true, color: "Region", xTitle: "CO2 per person in 2024, tonnes", caption: "Spread out by CO2 per person" },
        { layout: "line", x: "Tonnes per person", log: true, color: "Region", xTitle: "CO2 per person in 2024, tonnes", hi: { col: "Tonnes per person", op: "above", val: 10 }, names: true, caption: "{lit} of them emit more than 10 tonnes a person" },
        { layout: "clusters", group: "Region", color: "Region", hi: { col: "Tonnes per person", op: "below", val: 1 }, caption: "{lit} emit less than 1 tonne a person" }] },
      note: "Built by stories/co2-per-person/build.py." },
  },
});
// ink in water reads the dial's drone shares, so it comes once they are in
SAMPLES.ink = {
  name: "Who exports the world's drones, in ink",
  data: (() => { const d = SAMPLES.dial.data, rest = 100 - d.slice(1).reduce((a, r) => a + +r[1], 0); return [...d, ["Everyone else", rest.toFixed(2)]]; })(),
  bindings: { label: 0, value: 1, filter: null },
  settings: { title: "China ships over a third of the world's drones, Hong Kong another fifth", subtitle: "Share of world exports of unmanned aircraft, 2024, %",
    suffix: "%", decimals: "1", colorOverrides: "Everyone else: #a9a59c", ...DRONE_SOURCE,
    note: "Everyone else: the other reporting countries, the rest of 100%. Built by stories/drone-trade/build.py." },
};
global.SAMPLES = SAMPLES;
})(window);
