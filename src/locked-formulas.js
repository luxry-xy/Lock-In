// ===== Locked → Ask: the formula sheet =====
// One line each: id | name | formula | symbol:names:unit (or symbol=value:names:unit for a constant) | words that point to it | the visual that goes with it
// "names" are what a problem might call it, best first, split by "/". To add a formula, add a line. Constants can be changed on its card.
const LFORMULAS = String.raw`
speed | Speed | v = d/t | v:average speed/speed/velocity/fast:m/s; d:distance/far:m; t:time/long:s | travel travels drives runs trip average |
accel | Acceleration | a = (v - v_0)/t | a:acceleration/accelerate:m/s^2; v:final velocity/final speed/velocity/speed/reaches/fast:m/s; v_0:initial velocity/initial speed/starting speed/from:m/s; t:time/long:s | speeds slows accelerates rest |
kinx | Distance while accelerating | d = v_0*t + a*t^2/2 | d:displacement/distance/height/far/high/tall:m; v_0:initial velocity/initial speed/starting speed:m/s; a:acceleration/accelerates:m/s^2; t:time/long:s | dropped falls accelerates rest fall |
kinv | Velocity without time | v^2 = v_0^2 + 2*a*d | v:final velocity/final speed/velocity/speed/fast:m/s; v_0:initial velocity/initial speed/starting speed:m/s; a:acceleration/accelerates:m/s^2; d:displacement/distance/height/far/high/tall:m | dropped hits ground stop accelerates |
projr | Range of a launch (lands at the same height) | R = v_0^2*sin(2*theta)/g | R:range/horizontal distance/distance/far:m; v_0:initial velocity/initial speed/speed/launched/kicked/thrown/fired:m/s; theta:launch angle/angle/at:deg; g=9.8:gravity:m/s^2 | launched launch projectile kicked thrown fires fired cannon hit angle range | projectile
projh | Peak height of a launch | H = (v_0*sin(theta))^2/(2*g) | H:maximum height/max height/peak height/height/high:m; v_0:initial velocity/initial speed/speed/launched/kicked/thrown/fired:m/s; theta:launch angle/angle/at:deg; g=9.8:gravity:m/s^2 | launched launch projectile kicked thrown fires fired cannon hit angle maximum | projectile
projt | Time in the air (lands at the same height) | t = 2*v_0*sin(theta)/g | t:time in the air/time/hang time/long:s; v_0:initial velocity/initial speed/speed/launched/kicked/thrown/fired:m/s; theta:launch angle/angle/at:deg; g=9.8:gravity:m/s^2 | launched launch projectile kicked thrown fires fired cannon hit angle air | projectile
newton2 | Newton's second law | F = m*a | F:net force/force:N; m:mass/heavy:kg; a:acceleration/accelerate:m/s^2 | push pulled accelerates newton | incline
weight | Weight | W = m*g | W:weight/force of gravity:N; m:mass:kg; g=9.8:gravity:m/s^2 | weigh earth |
friction | Friction | F_f = mu*F_N | F_f:friction force/force of friction/friction:N; mu:coefficient of friction/coefficient:; F_N:normal force:N | friction surface sliding | incline
momentum | Momentum | p = m*v | p:momentum:kg*m/s; m:mass:kg; v:velocity/speed/fast:m/s | momentum |
impulse | Impulse | F*t = m*dv | F:average force/force:N; t:time/long:s; m:mass:kg; dv:change in velocity/change in speed/velocity:m/s | impulse hit ball |
ke | Kinetic energy | KE = m*v^2/2 | KE:kinetic energy:J; m:mass:kg; v:velocity/speed/fast:m/s | kinetic moving energy |
pe | Gravitational potential energy | PE = m*g*h | PE:gravitational potential energy/potential energy:J; m:mass:kg; g=9.8:gravity:m/s^2; h:height/high:m | potential lifted above shelf |
drop | Speed after a drop (no friction) | v = sqrt(2*g*h) | v:final speed/speed/velocity/fast:m/s; g=9.8:gravity:m/s^2; h:height/high/tall:m | dropped roller coaster hill falls hits ground bottom |
work | Work | W = F*d*cos(theta) | W:work:J; F:force:N; d:distance/displacement/far:m; theta=0:angle:deg | work pushes pulls box |
power | Power | P = W/t | P:power:W; W:work/energy:J; t:time/long:s | power watts motor |
spring | Hooke's law | F = k*x | F:force:N; k:spring constant:N/m; x:stretch/compression/displacement/stretched/compressed:m | spring stretch hooke | pendulum
springe | Spring energy | U = k*x^2/2 | U:elastic potential energy/potential energy/energy:J; k:spring constant:N/m; x:stretch/compression/displacement/stretched/compressed:m | spring stored elastic | pendulum
centrip | Centripetal force | F = m*v^2/r | F:centripetal force/force/tension:N; m:mass:kg; v:speed/velocity/fast:m/s; r:radius:m | circle circular curve centripetal |
centripa | Centripetal acceleration | a = v^2/r | a:centripetal acceleration/acceleration:m/s^2; v:speed/velocity/fast:m/s; r:radius:m | circle circular curve centripetal |
gravity | Universal gravitation | F = G*m_1*m_2/r^2 | F:gravitational force/force of gravity/force:N; G=6.674e-11:gravitational constant:; m_1:first mass/mass:kg; m_2:second mass/mass:kg; r:distance/separation/radius/apart:m | planets gravitational attraction between |
pendT | Pendulum period | T = 2*pi*sqrt(L/g) | T:period:s; L:length/long:m; g=9.8:gravity:m/s^2 | pendulum swing | pendulum
springT | Period of a mass on a spring | T = 2*pi*sqrt(m/k) | T:period:s; m:mass:kg; k:spring constant:N/m | spring oscillates period | pendulum
torque | Torque | tau = r*F*sin(theta) | tau:torque:N*m; r:lever arm/distance/length/radius:m; F:force:N; theta=90:angle:deg | torque wrench rotate door |
wave | Wave speed | v = f*lambda | v:wave speed/speed/velocity:m/s; f:frequency:Hz; lambda:wavelength:m | wave sound string | wave
period | Frequency and period | f = 1/T | f:frequency:Hz; T:period:s | frequency period oscillation | wave
density | Density | rho = m/V | rho:density:g/mL; m:mass:g; V:volume:mL | density float sink |
pressure | Pressure | P = F/A | P:pressure:Pa; F:force:N; A:area:m^2 | pressure |
fluid | Pressure under a fluid | P = rho*g*h | P:gauge pressure/pressure:Pa; rho:density:kg/m^3; g=9.8:gravity:m/s^2; h:depth/height/deep:m | underwater depth fluid |
buoy | Buoyant force | F_b = rho*V*g | F_b:buoyant force/buoyancy:N; rho:density:kg/m^3; V:volume:m^3; g=9.8:gravity:m/s^2 | buoyant submerged floats |
ohm | Ohm's law | V = I*R | V:voltage/volts/potential difference:V; I:current/amps:A; R:resistance/resistor:ohm | circuit battery resistor | circuit
epower | Electric power | P = I*V | P:power/watts:W; I:current:A; V:voltage:V | circuit bulb power | circuit
epowerr | Power in a resistor | P = I^2*R | P:power/watts:W; I:current:A; R:resistance/resistor:ohm | circuit resistor power heat | circuit
coulomb | Coulomb's law | F = k*q_1*q_2/r^2 | F:electric force/electrostatic force/force:N; k=8.99e9:Coulomb constant:; q_1:first charge/charge:C; q_2:second charge/charge:C; r:distance/separation/apart:m | charges electric coulomb |
snell | Snell's law | n_1*sin(theta_1) = n_2*sin(theta_2) | n_1:first index of refraction/index of refraction:; theta_1:angle of incidence/incident angle:deg; n_2:second index of refraction/index of refraction:; theta_2:angle of refraction/refracted angle/angle:deg | light refraction glass water |
lens | Thin lens and mirror equation | 1/f = 1/d_o + 1/d_i | f:focal length:cm; d_o:object distance/object:cm; d_i:image distance/image:cm | lens mirror focal |
photon | Photon energy | E = h*f | E:energy:J; h=6.626e-34:Planck's constant:J*s; f:frequency:Hz | photon light |
photonl | Photon energy from wavelength | E = h*c/lambda | E:energy:J; h=6.626e-34:Planck's constant:J*s; c=2.998e8:speed of light:m/s; lambda:wavelength:nm | photon light |
lightw | Light: wavelength and frequency | c = f*lambda | c=2.998e8:speed of light:m/s; f:frequency:Hz; lambda:wavelength:nm | light photon wavelength frequency | wave
emc | Mass and energy | E = m*c^2 | E:energy:J; m:mass:kg; c=2.998e8:speed of light:m/s | nuclear mass converted |
ideal | Ideal gas law | P*V = n*R*T | P:pressure:atm; V:volume:L; n:moles/amount:mol; R=0.08206:gas constant:; T:temperature:K | gas ideal container balloon tank stp | gas
boyle | Boyle's law | P_1*V_1 = P_2*V_2 | P_1:initial pressure/pressure:atm; V_1:initial volume/volume:L; P_2:final pressure/new pressure/pressure:atm; V_2:final volume/new volume/volume:L | gas compressed expands constant temperature | gas
charles | Charles's law | V_1/T_1 = V_2/T_2 | V_1:initial volume/volume:L; T_1:initial temperature/temperature:K; V_2:final volume/new volume/volume:L; T_2:final temperature/new temperature/temperature:K | gas balloon heated cooled constant pressure | gas
gaylussac | Gay-Lussac's law | P_1/T_1 = P_2/T_2 | P_1:initial pressure/pressure:atm; T_1:initial temperature/temperature:K; P_2:final pressure/new pressure/pressure:atm; T_2:final temperature/new temperature/temperature:K | gas tank heated constant volume rigid | gas
combined | Combined gas law | P_1*V_1/T_1 = P_2*V_2/T_2 | P_1:initial pressure/pressure:atm; V_1:initial volume/volume:L; T_1:initial temperature/temperature:K; P_2:final pressure/new pressure/pressure:atm; V_2:final volume/new volume/volume:L; T_2:final temperature/new temperature/temperature:K | gas | gas
molarity | Molarity | M = n/V | M:molarity/concentration:M; n:moles:mol; V:volume/liters:L | solution dissolved molar |
dilute | Dilution | M_1*V_1 = M_2*V_2 | M_1:initial concentration/stock/initial molarity/concentration:M; V_1:initial volume/volume:L; M_2:final concentration/new concentration/final molarity/concentration:M; V_2:final volume/new volume/volume:L | dilute diluted dilution stock |
moles | Moles from grams | n = m/M_m | n:moles:mol; m:mass/grams:g; M_m:molar mass:g/mol | moles molar mass |
heat | Heat (calorimetry) | q = m*c*dT | q:heat/energy:J; m:mass:g; c=4.184:specific heat/specific heat capacity:J/(g*C); dT:temperature change/change in temperature/temperature rise:Cdeg | heat water calorimeter warm raise specific |
gibbs | Gibbs free energy | dG = dH - T*dS | dG:gibbs free energy/free energy:kJ/mol; dH:enthalpy change/enthalpy:kJ/mol; T:temperature:K; dS:entropy change/entropy:kJ/(mol*K) | spontaneous gibbs |
ph | pH | pH = -log(H) | pH:pH:; H:hydrogen ion concentration/hydronium concentration/concentration of H+/concentration:M | acid ph | titration
poh | pOH | pOH = -log(OH) | pOH:pOH:; OH:hydroxide ion concentration/hydroxide concentration/concentration of OH-/concentration:M | base hydroxide poh | titration
phpoh | pH and pOH | pH + pOH = 14 | pH:pH:; pOH:pOH: | ph poh | titration
hh | Henderson-Hasselbalch (buffer pH) | pH = pKa + log(A/HA) | pH:pH:; pKa:pKa:; A:conjugate base concentration/conjugate base/base:M; HA:weak acid concentration/weak acid/acid:M | buffer pka | titration
halflife | Half-life decay | N = N_0*(1/2)^(t/h) | N:amount left/remains/remaining/left:; N_0:starting amount/initial amount/original amount/sample:; t:time/elapsed/long/after:yr; h:half-life/half life:yr | radioactive decay half-life isotope carbon | growth
firstorder | First-order rate law | ln(A) = ln(A_0) - k*t | A:final concentration/concentration:M; A_0:initial concentration:M; k:rate constant:; t:time/long:s | first-order kinetics rate |
nernst | Nernst equation (25 °C) | E = E_0 - 0.0592/n*log(Q) | E:cell potential:V; E_0:standard cell potential/standard potential:V; n:electrons transferred/electrons:; Q:reaction quotient: | cell nernst |
hwq | Hardy-Weinberg: carriers | H = 2*(1 - q)*q | H:heterozygous frequency/carriers/heterozygotes:; q:recessive allele frequency/recessive allele/q: | hardy weinberg allele population | hardy
hwr | Hardy-Weinberg: recessive trait | R = q^2 | R:recessive phenotype frequency/recessive phenotype/homozygous recessive:; q:recessive allele frequency/recessive allele: | hardy weinberg allele population | hardy
expgrow | Exponential growth | N = N_0*e^(r*t) | N:final population/population:; N_0:initial population/starting population/start:; r:growth rate/rate:; t:time/long:yr | population grows exponential bacteria continuous | growth
magnif | Magnification | M = I/A | M:magnification:; I:image size/image:mm; A:actual size/actual:mm | microscope magnification |
simple | Simple interest | I = P*r*t | I:interest:$; P:principal/deposit/invest/loan:$; r:interest rate/rate:%; t:time/years/long:yr | simple interest | interest
compound | Compound interest | A = P*(1 + r/n)^(n*t) | A:final amount/amount/balance/worth/have:$; P:principal/deposit/invest/initial/loan:$; r:interest rate/rate:%; n=1:times a year:; t:time/years/long:yr | compounded interest savings account | interest
continuous | Continuous compound interest | A = P*e^(r*t) | A:final amount/amount/balance/worth/have:$; P:principal/deposit/invest/initial:$; r:interest rate/rate:%; t:time/years/long:yr | continuously compounded | interest
pctchange | Percent change | p = (b - a)/a*100 | p:percent change/percent increase/percent decrease/percentage change:; a:original/from/old/started:; b:new/to/final: | percent increase decrease |
elasticity | Price elasticity of demand | E = Q/P | E:price elasticity/elasticity:; Q:percent change in quantity/quantity demanded/quantity:%; P:percent change in price/price:% | elasticity demand price | supply
multiplier | Spending multiplier | k = 1/(1 - m) | k:spending multiplier/multiplier:; m:marginal propensity to consume/mpc: | multiplier mpc |
gdp | GDP by spending | Y = C + I + G + X | Y:gdp:$; C:consumption/consumer spending:$; I:investment:$; G:government spending/government purchases:$; X:net exports:$ | gdp |
realgdp | Real GDP | R = N/D*100 | R:real gdp:$; N:nominal gdp:$; D:gdp deflator/price index/deflator: | real nominal deflator |
unemp | Unemployment rate | U = u/L*100 | U:unemployment rate:; u:unemployed:; L:labor force: | unemployment |
pyth | Pythagorean theorem | a^2 + b^2 = c^2 | a:leg/side:m; b:other leg/leg/side:m; c:hypotenuse:m | right triangle legs hypotenuse ladder | triangle
circarea | Area of a circle | A = pi*r^2 | A:area:m^2; r:radius:m | circle |
circum | Circumference | C = 2*pi*r | C:circumference:m; r:radius:m | circle around |
sphere | Volume of a sphere | V = 4/3*pi*r^3 | V:volume:m^3; r:radius:m | sphere ball |
cylinder | Volume of a cylinder | V = pi*r^2*h | V:volume:m^3; r:radius:m; h:height/tall/high:m | cylinder can |
cone | Volume of a cone | V = pi*r^2*h/3 | V:volume:m^3; r:radius:m; h:height/tall/high:m | cone |
rectarea | Area of a rectangle | A = l*w | A:area:m^2; l:length/long:m; w:width/wide:m | rectangle rectangular |
triarea | Area of a triangle | A = b*h/2 | A:area:m^2; b:base:m; h:height:m | triangle | triangle
zscore | z-score | z = (x - mu)/sigma | z:z-score/z score:; x:value/score/x:; mu:mean/average:; sigma:standard deviation/sd: | z-score normal | normal
margin | Margin of error (proportion) | E = z*sqrt(p*(1 - p)/n) | E:margin of error:; z=1.96:critical value:; p:sample proportion/proportion:; n:sample size/sample: | margin error proportion poll survey | normal
arith | Arithmetic sequence | a_n = a_1 + (n - 1)*d | a_n:nth term/term:; a_1:first term:; n:term number/n:; d:common difference: | arithmetic sequence |
geom | Geometric sequence | a_n = a_1*r^(n - 1) | a_n:nth term/term:; a_1:first term:; r:common ratio/ratio:; n:term number/n: | geometric sequence |
geosum | Infinite geometric series | S = a_1/(1 - r) | S:sum:; a_1:first term:; r:common ratio/ratio: | infinite geometric series sum |
sinlaw | Law of sines | a/sin(A) = b/sin(B) | a:side a/side:m; A:angle a/angle:deg; b:side b/side:m; B:angle b/angle:deg | law sines triangle | triangle
coslaw | Law of cosines | c^2 = a^2 + b^2 - 2*a*b*cos(C) | c:side c/third side/opposite side:m; a:side a/side:m; b:side b/side:m; C:angle c/included angle/angle between/angle:deg | law cosines triangle | triangle
`;
