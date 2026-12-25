"""What each sea network was fitted to, and what it is asked for."""

JELLY = {
    "name": "Gemmell, Du Clos, Colin, Sutherland & Costello, high speed films of swimming moon jellyfish "
    "(Aurelia aurita), data of 'The most efficient metazoan swimmer creates a virtual wall' (Dryad)",
    "url": "https://doi.org/10.5061/dryad.djh9w0vzf",
    "licence": "CC0 1.0",
    "changes": "Bell outlines taken by thresholding the films (jelly.py), 12 points a side from the top of the bell "
    "to its margin, cut into single strokes, resampled to 32 steps, the drift over a stroke closed.",
}

CRAB = {
    "name": "Movie S6 of the supplement of 'Stealth and deception: adaptive motion camouflage in hunting broadclub "
    "cuttlefish' (Science Advances 2025): crabs walking on a ball, seen from above",
    "url": "https://doi.org/10.1126/sciadv.adr3686",
    "licence": "CC BY 4.0",
    "changes": "Tips and knees of four walking legs a side tracked in the film by our own tracker (crabtips.py), "
    "cut into strides, resampled to 32 steps and closed. The film shows no height, so none is recorded.",
}

TURTLE = {
    "name": "Booth, 'Kinematics of swimming and thrust production during powerstroking bouts of the swim frenzy "
    "in green turtle hatchlings', Biology Open 3 (2014): figures 3 and 4, two tethered hatchlings",
    "url": "https://doi.org/10.1242/bio.20149480",
    "licence": "CC BY 3.0",
    "changes": "The printed records of flipper angle and thrust read back from the two figures, column by column "
    "(cycles.py), cut at the top of each stroke, resampled to 32 steps and closed.",
}

CUTTLE = {
    "name": "'Giant cuttlefish (Sepia apama).webm' by southoz, Wikimedia Commons",
    "url": "https://commons.wikimedia.org/wiki/File:Giant_cuttlefish_(Sepia_apama).webm",
    "licence": "CC BY 2.0",
    "changes": "The reach of the fin's edge from the mantle measured in frames 301 to 551 by our own tracker "
    "(cuttlefin.py), smoothed along the fin, cut into beats, resampled to 32 steps and closed.",
}

RAY = {
    "name": "'Manta ray Bali.ogv' by NiTeChiLLeR, Wikimedia Commons",
    "url": "https://commons.wikimedia.org/wiki/File:Manta_ray_Bali.ogv",
    "licence": "CC BY 3.0",
    "changes": "The head, the shoulder, both wing tips and the middle of the near wing marked by eye on 27 frames "
    "(raymarks.py), turned into angles about the line of the body, the camera's slow turning taken out, cut into "
    "beats, resampled to 32 steps and closed.",
}

# The two animals of steam over the railway that no plate shows (../steam).
WHALE = {
    "name": "Kok, Hildebrand, MacArdle, Martinez, Garrison, Soldevilla & Hildebrand, Data for 'Kinematics and "
    "Energetics of Foraging Behavior in Rice's Whales of the Gulf of Mexico': tags on two whales",
    "url": "https://doi.org/10.6076/D1388N",
    "licence": "CC0 1.0",
    "changes": "Single fluke strokes cut out of the recorded pitch and dynamic acceleration (steam/whale.py), "
    "resampled to 32 steps and closed.",
}

MOUSE = {
    "name": "Ignatowska-Jankowska, Swaminathan, Gurkan Ozer, Kuck, Turkki & Uusisaari, BIJ2025-eNeuro-MoCap-"
    "Trajectories, data of 'Accurate tracking of locomotory kinematics in mice moving "
    "freely in three-dimensional environments' (eNeuro 2025): untreated mice on a treadmill",
    "url": "https://doi.org/10.5281/zenodo.15493339",
    "licence": "CC BY 4.0",
    "changes": "The markers of hip, back, knee and ankle of the right side cut into strides (steam/mouse.py), "
    "scaled by each mouse's leg, resampled to 32 steps and closed.",
}

BLUBBER = {
    "name": "Neil and Askew, 'Jet-paddling jellies: swimming performance in the Rhizostomeae jellyfish Catostylus "
    "mosaicus - videos', University of Leeds 2018, the three swimming films",
    "url": "https://doi.org/10.5518/460",
    "licence": "CC BY 4.0",
    "changes": "The outline of the bell followed in each frame, stood upright by a lean read by eye (blubber.py), 12 "
    "points a flank from the apex to the margin, cut into single strokes, resampled to 32 steps and closed.",
}

BOUT = {
    "name": "Bordehore, Manchado-Perez and Fonfria, data set for 'Swimming ability of the Carybdea marsupialis "
    "(Cnidaria: Cubozoa: Carybdeidae): implications for its spatial distribution' (Zenodo)",
    "url": "https://doi.org/10.5281/zenodo.11203207",
    "licence": "CC BY 4.0",
    "changes": "The tracked places smoothed over a tenth of a second, turned into pace and turning, cut into windows "
    "of 3.2 seconds of 32 steps, and mirrored.",
}

# use: which columns of a cycle's cue the network is given. Fewer than were
# measured where a number no two cycles share would let so small a set be looked
# up. speed: the last of them says which cycles are alike. options: the training
# settings, picked among a few by the leave-one-animal-out score.
CREATURES = {
    "jelly": {
        "cues": [],
        "use": [],
        "speed": False,
        "grouped": False,
        "sources": [JELLY],
        "options": {"pack": 2, "batch": 32, "power": 0.6, "residual": 3.0},
    },
    "turtle": {
        "cues": ["seconds a stroke"],
        "use": [0],
        "speed": True,
        "grouped": False,
        "sources": [TURTLE],
        "options": {"steps": 10000},
    },
    "cuttle": {
        "cues": [],
        "use": [],
        "speed": False,
        "grouped": False,
        "sources": [CUTTLE],
    },
    "ray": {
        "cues": [],
        "use": [],
        "speed": False,
        "grouped": False,
        "sources": [RAY],
        "options": {"batch": 32, "pack": 2, "particles": 64, "width": 48},
    },
    "blubber": {
        "cues": [],
        "use": [],
        "speed": False,
        "grouped": False,
        "sources": [BLUBBER],
        "options": {"pack": 2, "batch": 32, "power": 0.6, "residual": 3.0},
    },
    "bout": {
        "cues": ["log10 of the bell's width in millimeters"],
        "use": [0],
        "speed": True,
        "grouped": False,
        "sources": [BOUT],
        "options": {"width": 96, "particles": 512, "patterns": 24, "power": 0.6, "residual": 2.0},
    },
    "crab": {
        "cues": ["1 leading side, 0 trailing", "planted tips' travel, half widths a second"],
        "use": [0, 1],
        "speed": True,
        "grouped": True,
        "sources": [CRAB],
        "options": {"residual": 3.0},
    },
    "whale": {
        "cues": ["how steeply it climbs, radians", "seconds a stroke"],
        "use": [0, 1],
        "speed": True,
        "grouped": False,
        "sources": [WHALE],
        "options": {"steps": 2000, "pack": 4, "batch": 64, "patterns": 32, "residual": 3.0},
    },
    "mouse": {
        "cues": ["speed, leg lengths a second"],
        "use": [0],
        "speed": True,
        "grouped": False,
        "sources": [MOUSE],
        "options": {"steps": 8000, "pack": 4, "batch": 64, "patterns": 16},
    },
}
