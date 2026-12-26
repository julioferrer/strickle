// Transcription of US 6,915,756 B1 tables 1-6 (read from the page images). mm.
import {writeFileSync} from 'node:fs';
const t2='122.6,-38.6 123.5,-35.7 123.5,-30.5 123.4,-25.3 122.7,-19.9 121.7,-14.7 120.6,-9.6 119.5,-4.5 118.3,0.6 117.1,5.7 115.7,10.8 114.3,15.8 112.9,20.8 111.3,25.7 109.7,30.7 108,35.6 106.3,40.5 104.5,45.4 102.6,50.2 100.6,55 98.6,59.8 96.5,64.5 94.3,69.2 92.1,73.9 89.8,78.6 87.4,83.2 85,87.8 82.4,92.3 79.9,96.8 77.2,101.2 74.5,105.6 71.7,110 68.8,114.3 65.9,118.6 62.9,122.8 59.8,127 56.7,131.2 53.6,135.3 50.3,139.3 47,143.3 43.7,147.3 40.3,151.2 36.8,155.1 33.3,158.9 29.8,162.3';
const t5='196.6,-49.9 191.5,-40.9 186.3,-33 181,-25.3 175.7,-17.7 170.3,-10.1 165,-2.5 159.8,5.2 154.7,13.1 149.7,21 144.8,29 139.9,37 135.1,45 130.2,53.6 125.3,61.1 120.4,69.1 115.5,77.1 110.5,85.1 105.6,93 100.6,100.9 95.5,108.8 90.5,116.7 85.4,124.6 80.4,132.4 75.3,140.3 70.3,148.2 65.2,156 60.2,163.9 55.1,171.8 50.1,179.6 45,187.5';
const p=s=>s.split(' ').map(x=>x.split(',').map(Number));
writeFileSync('data/validation/mclachlan-hasell.json',JSON.stringify({source:'US 6,915,756 B1, tables 1-6, transcribed from page images',
 notes:['Material is not stated in the patent, so only frequency RATIOS are compared.','Crown: flat, 10 mm thick (stated for example 1 and its variants; ASSUMED for example 2).',
 'Table 5 node 12 is printed y=36; neighbours are 29 and 45, so 37 is used. Node 14 is printed 536; 53.6 is used.','Table 1 (example 1) used here is the row after the 3rd iteration.'],
 bells:[{name:'Example 1',outerArc:[[125.2,-17.7],[98.3,85.9],[36,172.8]],outerRim:[125.2,-38.4],inner:p(t2),crownThickness:10,hz:[343,696,1034,1361,1692,2045,2434]},
 {name:'Example 2',outerLine:[[200,-50],[50,200]],inner:p(t5),crownThickness:10,hz:[186,375,556,739,919,1121,1300]}],modes:'(m,0), m=2..8'},null,1));
