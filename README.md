# Space Tuff Stuff

An astronomy and space engineering research terminal.

<p align="center">
  <a href="https://space-tuff-stuff.onrender.com/"><strong><i>la website</i></strong></a>
</p>
Sooooooo, i like soace alright. i like learnin stuff about blah blah the normal autistic stuff. but, i COULD NEVER find a website that actually has some miscellaneous coop tools that might be useful for using my telscope or just learning.
and hence, i MADE THE SITE HAHAHAHAHGA

Space Tuff Stuff is a collection of astronomy, astrophysics, and orbital mechanics tools. It uses real astronomical catalogues, live data sources, mathematical models, and interactive visualisations.

The interface is based on old 1980s computer terminals. the site also has a curvy type screen thingey which a lot of old crt screens had so thats tuff asw

---

## the stuff thats tuff

1. Celestial Observatory

An interactive view of the sky using real astronomical data.

- Planetary positions from NASA/JPL Horizons.
- Sky coordinates and horizontal coordinates.
- Hipparcos star catalogue.
- Proper-motion-based stellar position calculations.
- Object inspection and sky visualisation.

2. Deep Space Navigator

A way to explore stars and confirmed exoplanets.

- Stellar catalogue visualisation.
- Star positions and proper motion.
- Confirmed exoplanet data.
- Host-star information.
- Orbital parameter inspection.

3. Gaia Cartography

Exploring data from the ESA Gaia mission.

- Gaia catalogue searches.
- Cone searches around celestial coordinates.
- Astrometric source information.
- Stellar data inspection.

4. Astrodynamics Workstation

A small orbital mechanics workstation.

- Keplerian orbital propagation.
- Orbital elements.
- Position and velocity calculations.
- Orbital period and energy.
- Hohmann transfer calculations.

5. J₂ Propagator

An orbital propagation tool that includes the effect of Earth's oblateness. (basically its a lumpy boi)

Earth isn't a perfect sphere. Its equatorial bulge affects satellite orbits, so this instrument explores the J₂ perturbation.

6. Solar Radio Observatory

A look at actual solar observations from different observatories.

- e-CALLISTO radio observations.
- NOAA GOES X-ray flux measurements.
- NASA Solar Dynamics Observatory images.
- AIA 171 Å, 193 Å and 304 Å channels.
- Solar observation timestamps and source information.

7. Observing Planner

A tool for working out when celestial objects can be observed.

- Visibility calculations.
- Altitude and azimuth.
- Observing windows.
- Rise, set and transit information.

8. Mission Engineering

A collection of spacecraft and mission-design calculations.

- Spacecraft mass estimates.
- Propulsion calculations.
- Delta-v calculations.
- Power and resource budgeting.

9. SETI Signal Laboratory

A little signal-analysis workspace.

- FFT-based frequency analysis.
- Signal visualisation.
- Spectral inspection.

---
## meth (mathematics)

A lot of the project is based on classical mechanics, orbital mechanics, coordinate transformations and signal processing.

Here are some of the main relationships used throughout it.

### Keplerian orbital motion

The two-body orbital model starts with Newton's law of gravitation:

$$
F=\frac{GMm}{r^2}
$$

For an orbit around a central body, the standard gravitational parameter is:

$$
\mu=GM
$$

The vis-viva equation relates orbital speed to the current distance and semi-major axis:

$$
v=\sqrt{\mu\left(\frac{2}{r}-\frac{1}{a}\right)}
$$

where:

- $v$ is orbital speed.
- $r$ is distance from the central body.
- $a$ is semi-major axis.
- $\mu$ is the gravitational parameter.

### Orbital period

For an elliptical orbit:

$$
T=2\pi\sqrt{\frac{a^3}{\mu}}
$$

This is Kepler's third law in its Newtonian form.

### Hohmann transfers

For two circular, coplanar orbits, the transfer orbit has a semi-major axis:

$$
a_t=\frac{r_1+r_2}{2}
$$

The transfer time is half its orbital period:

$$
t_t=\pi\sqrt{\frac{a_t^3}{\mu}}
$$

The ideal transfer assumes impulsive burns and ignores perturbations and other mission constraints.

### Earth's $J_2$ perturbation

Earth's non-spherical gravitational field can be approximated using the second zonal harmonic coefficient $J_2$.

One commonly used form of the gravitational potential is:

$$
U=\frac{\mu}{r}
\left[
1-J_2\left(\frac{R_E}{r}\right)^2
P_2(\sin\phi)
\right]
$$

where:

$$
P_2(x)=\frac{1}{2}(3x^2-1)
$$

Here $R_E$ is Earth's reference radius and $\phi$ is geocentric latitude.

### Signal processing

The SETI Signal Laboratory uses the Fast Fourier Transform to inspect frequency components in sampled signals.

For a discrete signal $x[n]$, the discrete Fourier transform is:

$$
X[k]=\sum_{n=0}^{N-1}x[n]e^{-i2\pi kn/N}
$$

The FFT is an efficient algorithm for calculating this transform.

---

## Data sources

Some of the sources include:


| Source | Used for |
| --- | --- |
| NASA/JPL Horizons | Solar System ephemerides |
| ESA Hipparcos | Stellar catalogue |
| ESA Gaia | Astrometry and stellar data |
| NASA Exoplanet Archive | Confirmed exoplanets |
| NOAA GOES | Solar X-ray measurements |
| NASA SDO | Solar images |
| e-CALLISTO | Solar radio observations |


External services can occasionally be unavailable, slow, or delayed. so not my problem.

---


## Running locally

You'll need Python 3 and Git.

Clone the repository:

```bash
git clone https://github.com/Evyvaan-Space-Lover/space-tuff-stuff.git
cd space-tuff-stuff
```

Install dependencies:

```bash
pip install -r requirements.txt
```

Start the server:

```bash
python3 -m uvicorn server:app --host 0.0.0.0 --port 8000
```

Open:

```
http://localhost:8000
```

The application needs an internet connection for its external data sources.

---

## Hosting

The website is hosted on Render:

https://space-tuff-stuff.onrender.com/

It uses Render's free web service tier, which means the server can spin down after inactivity. The first request after that can take a little while to load.

---

## License
<sub>Grass refers to various families of plants, with the grouping defined by either appearance or use. In the strictly biological sense, true grasses are plants of the family Poaceae. In folk taxonomy, the word defines a much broader set of small non-woody plants with narrow leaves.</sub>