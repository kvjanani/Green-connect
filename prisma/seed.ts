import { PrismaClient } from "@prisma/client";
import { computeSlaDeadline } from "../src/lib/geo";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding GreenConnect SQLite database...");

  // Clear existing data in dependency order for clean deterministic seeding
  await prisma.comment.deleteMany();
  await prisma.volunteerPledge.deleteMany();
  await prisma.resolutionUpdate.deleteMany();
  await prisma.issue.deleteMany();

  const now = new Date();
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600 * 1000);

  const issuesData = [
    {
      title: "Illegal Construction & Bulk Waste Dump at Riverwalk",
      description:
        "Pile of discarded drywall, broken pallets, plastic tarps, and contractor bags dumped along the Riverwalk access lane blocking the bike path.",
      category: "Illegal Dumping",
      severityScore: 78,
      urgencyTier: "High",
      status: "Resolved",
      latitude: 37.7815,
      longitude: -122.4082,
      address: "420 Riverwalk Blvd, Sector 2",
      neighborhood: "Riverfront Eco-District",
      beforeImageUrl: "/samples/illegal-dumping-before.svg",
      afterImageUrl: "/samples/illegal-dumping-after.svg",
      reporterName: "Maya Lin",
      assignedTeam: "Sanitation Rapid Response",
      corroborations: 6,
      verificationVotes: 9,
      ecoImpactSummary:
        "Prevented ~62 kg CO2e landfill leachate and cleared blocked riverside greenway.",
      co2RiskKg: 62.0,
      safetyPrecautions: JSON.stringify([
        "Keep clear of protruding nails and splintered timber pallets.",
        "Wear high-visibility vest along bike lane perimeter.",
        "Do not open unmarked adhesive buckets.",
      ]),
      actionPlan: JSON.stringify([
        "Dispatch Sanitation Rapid Response grapple loader.",
        "Sort clean timber/metal for recycling diversion.",
        "Install solar motion-sensor deterrent signage.",
      ]),
      aiConfidence: 95,
      aiSource: "gemini-vision",
      resolutionConfidence: 96,
      resolutionSummary:
        "Before/After visual inspection confirms 100% bulk debris clearance, swept asphalt surface, and restored bike lane access.",
      slaDeadline: computeSlaDeadline("High", hoursAgo(42)),
      resolvedAt: hoursAgo(8),
      createdAt: hoursAgo(42),
      updates: [
        {
          status: "Reported",
          note: "Citizen submitted geotagged photo of illegal dumping pile.",
          actorName: "Maya Lin",
          actorRole: "Citizen",
          createdAt: hoursAgo(42),
        },
        {
          status: "AI Triaged",
          note: "AI Vision classified Illegal Dumping (95% confidence, Severity 78/100).",
          actorName: "GreenConnect Vision AI",
          actorRole: "System AI",
          createdAt: hoursAgo(41.9),
        },
        {
          status: "Assigned",
          note: "Assigned to Sanitation Rapid Response truck unit #14.",
          actorName: "Civic Dispatch",
          actorRole: "Municipal Ops",
          createdAt: hoursAgo(36),
        },
        {
          status: "In Progress",
          note: "Crew arrived on-site with grapple loader and sorting bins.",
          actorName: "Sanitation Rapid Response",
          actorRole: "Municipal Ops",
          createdAt: hoursAgo(14),
        },
        {
          status: "Resolved",
          note: "All 1.4 tons of debris removed and swept clean. After-photo uploaded.",
          actorName: "Sanitation Rapid Response",
          actorRole: "Municipal Ops",
          imageUrl: "/samples/illegal-dumping-after.svg",
          createdAt: hoursAgo(8),
        },
      ],
      pledges: [
        {
          volunteerName: "Maya Lin",
          squadName: "Riverfront Guardians",
          hoursPledged: 1.5,
          pointsEarned: 150,
          role: "Site Spotter",
        },
        {
          volunteerName: "Devon Brooks",
          squadName: "Riverfront Guardians",
          hoursPledged: 2.0,
          pointsEarned: 180,
          role: "Perimeter Safety",
        },
      ],
      comments: [
        {
          authorName: "Maya Lin",
          authorRole: "Citizen",
          content: "Thank you for the super fast turnaround! The path is completely clear now.",
          createdAt: hoursAgo(5),
        },
      ],
    },
    {
      title: "Clogged Stormwater Catch Basin at Mission Creek",
      description:
        "Heavy leaf mat, silt, and plastic bottles packed over the dual storm grate causing knee-deep pooling across the crosswalk.",
      category: "Clogged Storm Drain",
      severityScore: 72,
      urgencyTier: "High",
      status: "Verified",
      latitude: 37.7621,
      longitude: -122.4214,
      address: "845 Valencia Creek Way",
      neighborhood: "Mission Creek Basin",
      beforeImageUrl: "/samples/clogged-drain-before.svg",
      afterImageUrl: "/samples/clogged-drain-after.svg",
      reporterName: "Carlos Mendez",
      assignedTeam: "Stormwater & Drainage Ops",
      corroborations: 8,
      verificationVotes: 15,
      ecoImpactSummary:
        "Mitigated flash-flood runoff and blocked ~21 kg CO2e equivalent street sediment washout.",
      co2RiskKg: 21.4,
      safetyPrecautions: JSON.stringify([
        "Avoid standing water near curb edge due to submerged grate.",
        "Use insulated grabbers when clearing matted urban debris.",
      ]),
      actionPlan: JSON.stringify([
        "Clear surface grate plastics and compostable leaf litter.",
        "Jet-flush subterranean catch basin trap.",
        "Verify rapid drainage flow post-clearing.",
      ]),
      aiConfidence: 94,
      aiSource: "local-heuristic",
      resolutionConfidence: 97,
      resolutionSummary:
        "Drainage grate completely unobstructed; standing water drained and catch basin flow confirmed normal.",
      slaDeadline: computeSlaDeadline("High", hoursAgo(60)),
      resolvedAt: hoursAgo(18),
      createdAt: hoursAgo(60),
      updates: [
        {
          status: "Reported",
          note: "Flooded crosswalk reported with photo evidence.",
          actorName: "Carlos Mendez",
          actorRole: "Citizen",
          createdAt: hoursAgo(60),
        },
        {
          status: "AI Triaged",
          note: "Detected Clogged Storm Drain with flash-flooding cue (Severity 72).",
          actorName: "GreenConnect Vision AI",
          actorRole: "System AI",
          createdAt: hoursAgo(59.9),
        },
        {
          status: "Assigned",
          note: "Stormwater & Drainage Ops + Mission Eco-Squad mobilized.",
          actorName: "Civic Dispatch",
          actorRole: "Municipal Ops",
          createdAt: hoursAgo(48),
        },
        {
          status: "Resolved",
          note: "Grate cleared and catch basin hydro-flushed.",
          actorName: "Stormwater & Drainage Ops",
          actorRole: "Municipal Ops",
          imageUrl: "/samples/clogged-drain-after.svg",
          createdAt: hoursAgo(18),
        },
        {
          status: "Verified",
          note: "15 neighborhood citizens corroborated clean restoration.",
          actorName: "Community Verification",
          actorRole: "Eco-Squad",
          createdAt: hoursAgo(10),
        },
      ],
      pledges: [
        {
          volunteerName: "Carlos Mendez",
          squadName: "Creek Defenders",
          hoursPledged: 2.5,
          pointsEarned: 240,
          role: "Drain Clearing",
        },
        {
          volunteerName: "Priya Nair",
          squadName: "Creek Defenders",
          hoursPledged: 2.0,
          pointsEarned: 200,
          role: "Sorting Specialist",
        },
      ],
      comments: [
        {
          authorName: "Priya Nair",
          authorRole: "Eco-Squad Lead",
          content: "Verified after this morning's rain shower—zero pooling now!",
          createdAt: hoursAgo(9),
        },
      ],
    },
    {
      title: "Hydrocarbon Sheen & Chemical Foam in Riverfront Channel",
      description:
        "Iridescent oil sheen and white chemical foam discharging from the secondary storm outfall into Riverfront Channel near duck nesting reeds.",
      category: "Water Contamination",
      severityScore: 93,
      urgencyTier: "Critical",
      status: "In Progress",
      latitude: 37.7828,
      longitude: -122.4055,
      address: "512 Estuary Outfall Path",
      neighborhood: "Riverfront Eco-District",
      beforeImageUrl: "/samples/water-contamination.svg",
      afterImageUrl: null,
      reporterName: "Elena Rostova",
      assignedTeam: "Environmental Hazmat Unit",
      corroborations: 11,
      verificationVotes: 0,
      ecoImpactSummary:
        "Critical aquatic toxicity & dissolved oxygen drop (~118 kg CO2e ecological risk).",
      co2RiskKg: 118.5,
      safetyPrecautions: JSON.stringify([
        "Keep pets and children 10m back from contaminated bank.",
        "Do not inhale vapors near outfall discharge.",
        "Do not disturb containment booms once deployed.",
      ]),
      actionPlan: JSON.stringify([
        "Deploy floating absorbent oil booms across outfall cove.",
        "Sample water for hydrocarbon & surfactant spectroscopy.",
        "Trace upstream commercial washdown drains.",
      ]),
      aiConfidence: 96,
      aiSource: "gemini-vision",
      slaDeadline: computeSlaDeadline("Critical", hoursAgo(4)),
      createdAt: hoursAgo(4),
      updates: [
        {
          status: "Reported",
          note: "Urgent water sheen reported along estuary reeds.",
          actorName: "Elena Rostova",
          actorRole: "Citizen",
          createdAt: hoursAgo(4),
        },
        {
          status: "AI Triaged",
          note: "Critical Water Contamination flagged (Severity 93/100, 12h SLA active).",
          actorName: "GreenConnect Vision AI",
          actorRole: "System AI",
          createdAt: hoursAgo(3.9),
        },
        {
          status: "Assigned",
          note: "Environmental Hazmat Unit dispatched on Priority 1.",
          actorName: "Civic Dispatch",
          actorRole: "Municipal Ops",
          createdAt: hoursAgo(3.2),
        },
        {
          status: "In Progress",
          note: "Absorbent containment booms deployed; sampling underway.",
          actorName: "Environmental Hazmat Unit",
          actorRole: "Municipal Ops",
          createdAt: hoursAgo(1.5),
        },
      ],
      pledges: [
        {
          volunteerName: "Elena Rostova",
          squadName: "Estuary Watch",
          hoursPledged: 1.0,
          pointsEarned: 120,
          role: "Wildlife Spotter",
        },
      ],
      comments: [
        {
          authorName: "Hazmat Ops Lead",
          authorRole: "Municipal Staff",
          content: "Primary boom secured. Upstream valve isolation in progress.",
          createdAt: hoursAgo(1.2),
        },
      ],
    },
    {
      title: "Unfiltered Dark Plume from East Harbor Foundry Stack",
      description:
        "Dense black soot plume emitting intermittently for 45 minutes with strong acrid metallic odor drifting toward residential blocks.",
      category: "Industrial Smoke",
      severityScore: 88,
      urgencyTier: "Critical",
      status: "Assigned",
      latitude: 37.7689,
      longitude: -122.3891,
      address: "1900 Pier Access Rd, Dock 4",
      neighborhood: "East Harbor Industrial",
      beforeImageUrl: "/samples/industrial-smoke.svg",
      afterImageUrl: null,
      reporterName: "Marcus Vance",
      assignedTeam: "Air Quality Taskforce",
      corroborations: 9,
      verificationVotes: 0,
      ecoImpactSummary:
        "Severe PM2.5 particulate & VOC emission spike (~152 kg CO2e/hr impact).",
      co2RiskKg: 152.0,
      safetyPrecautions: JSON.stringify([
        "Close downwind windows and run indoor HEPA filtration.",
        "Wear N95 respirator outdoors within 500m downwind.",
      ]),
      actionPlan: JSON.stringify([
        "Deploy mobile AQI & PM2.5 telemetry van.",
        "Audit facility baghouse filter & scrubber logs.",
        "Issue immediate compliance citation if opacity > 20%.",
      ]),
      aiConfidence: 92,
      aiSource: "gemini-vision",
      slaDeadline: computeSlaDeadline("Critical", hoursAgo(2)),
      createdAt: hoursAgo(2),
      updates: [
        {
          status: "Reported",
          note: "Smoke plume photographed from Pier 4 overlook.",
          actorName: "Marcus Vance",
          actorRole: "Citizen",
          createdAt: hoursAgo(2),
        },
        {
          status: "AI Triaged",
          note: "Critical Industrial Smoke detected (Severity 88/100).",
          actorName: "GreenConnect Vision AI",
          actorRole: "System AI",
          createdAt: hoursAgo(1.9),
        },
        {
          status: "Assigned",
          note: "Air Quality Taskforce inspector en route with PM2.5 sensors.",
          actorName: "Civic Dispatch",
          actorRole: "Municipal Ops",
          createdAt: hoursAgo(1.1),
        },
      ],
      pledges: [],
      comments: [
        {
          authorName: "Marcus Vance",
          authorRole: "Citizen",
          content: "Wind is shifting northwest toward Market Plaza apartments.",
          createdAt: hoursAgo(0.8),
        },
      ],
    },
    {
      title: "Abandoned Paint Drums & E-Waste Near School Fence",
      description:
        "Three corroded metal solvent drums and cracked lithium battery packs left behind the elementary school perimeter wall.",
      category: "Hazardous Waste",
      severityScore: 95,
      urgencyTier: "Critical",
      status: "AI Triaged",
      latitude: 37.7755,
      longitude: -122.4188,
      address: "118 Market Plaza, Central Ward",
      neighborhood: "Downtown Civic Core",
      beforeImageUrl: "/samples/hazardous-waste.svg",
      afterImageUrl: null,
      reporterName: "Dr. Ananya Rao",
      assignedTeam: "Environmental Hazmat Unit",
      corroborations: 7,
      verificationVotes: 0,
      ecoImpactSummary:
        "Extreme heavy-metal & solvent leaching threat (~105 kg CO2e remediation footprint).",
      co2RiskKg: 105.0,
      safetyPrecautions: JSON.stringify([
        "Do NOT touch or open corroded drums or swollen battery cells.",
        "Keep students and pedestrians 15m clear upwind.",
        "Alert school crossing guard to redirect foot traffic.",
      ]),
      actionPlan: JSON.stringify([
        "Dispatch Environmental Hazmat Unit with containment overpacks.",
        "Run VOC sniffer & thermal scan on lithium packs.",
        "Manifest transport to licensed Class-1 disposal facility.",
      ]),
      aiConfidence: 97,
      aiSource: "gemini-vision",
      slaDeadline: computeSlaDeadline("Critical", hoursAgo(1.5)),
      createdAt: hoursAgo(1.5),
      updates: [
        {
          status: "Reported",
          note: "Hazard spotted along school perimeter walkway.",
          actorName: "Dr. Ananya Rao",
          actorRole: "Citizen",
          createdAt: hoursAgo(1.5),
        },
        {
          status: "AI Triaged",
          note: "Maximum Priority Hazardous Waste detected (Severity 95/100).",
          actorName: "GreenConnect Vision AI",
          actorRole: "System AI",
          createdAt: hoursAgo(1.4),
        },
      ],
      pledges: [],
      comments: [],
    },
    {
      title: "Storm-Downed Oak Blocking Elm Canopy Bike Trail",
      description:
        "Large split oak trunk and canopy branches fallen across both lanes of the Elm Canopy pedestrian/bike greenway after overnight gusts.",
      category: "Fallen Tree",
      severityScore: 70,
      urgencyTier: "High",
      status: "Assigned",
      latitude: 37.7717,
      longitude: -122.4425,
      address: "310 Elm Canopy Trail",
      neighborhood: "Oakridge Parklands",
      beforeImageUrl: "/samples/fallen-tree.svg",
      afterImageUrl: null,
      reporterName: "Liam O'Connor",
      assignedTeam: "Urban Forestry Crew",
      corroborations: 5,
      verificationVotes: 0,
      ecoImpactSummary:
        "Urban canopy loss (~35 kg CO2 sequestration deficit) and greenway obstruction.",
      co2RiskKg: 35.0,
      safetyPrecautions: JSON.stringify([
        "Watch for tensioned branches that may shift under weight.",
        "Verify no downed power cables tangled in upper canopy.",
      ]),
      actionPlan: JSON.stringify([
        "Section trunk with Urban Forestry chainsaw crew.",
        "Chip clean branches into park trail mulch.",
        "Schedule two native oak replacement saplings.",
      ]),
      aiConfidence: 91,
      aiSource: "local-heuristic",
      slaDeadline: computeSlaDeadline("High", hoursAgo(10)),
      createdAt: hoursAgo(10),
      updates: [
        {
          status: "Reported",
          note: "Trail blocked near mile marker 2.",
          actorName: "Liam O'Connor",
          actorRole: "Citizen",
          createdAt: hoursAgo(10),
        },
        {
          status: "AI Triaged",
          note: "Classified Fallen Tree (Severity 70/100).",
          actorName: "GreenConnect Vision AI",
          actorRole: "System AI",
          createdAt: hoursAgo(9.9),
        },
        {
          status: "Assigned",
          note: "Urban Forestry Crew scheduled with chipper truck.",
          actorName: "Civic Dispatch",
          actorRole: "Municipal Ops",
          createdAt: hoursAgo(6),
        },
      ],
      pledges: [
        {
          volunteerName: "Liam O'Connor",
          squadName: "Oakridge Canopy Crew",
          hoursPledged: 2.0,
          pointsEarned: 160,
          role: "Mulch Spreading",
        },
      ],
      comments: [],
    },
    {
      title: "Offline Solar Streetlight Array at Sunset Transit Stop",
      description:
        "Two consecutive solar LED lampposts remain dark after dusk; photovoltaic panels appear dusty and battery indicator blinks red.",
      category: "Broken Solar Streetlight",
      severityScore: 46,
      urgencyTier: "Moderate",
      status: "Reported",
      latitude: 37.7641,
      longitude: -122.4728,
      address: "1420 Irving Transit Ave",
      neighborhood: "Sunset Solar Corridor",
      beforeImageUrl: "/samples/broken-streetlight.svg",
      afterImageUrl: null,
      reporterName: "Nora Takahashi",
      assignedTeam: "Clean Grid Maintenance",
      corroborations: 3,
      verificationVotes: 0,
      ecoImpactSummary:
        "Clean energy micro-grid outage (~12.4 kg CO2e offset loss) impacting transit safety.",
      co2RiskKg: 12.4,
      safetyPrecautions: JSON.stringify([
        "Do not open pole base electrical hatch.",
        "Use crosswalk lighting when waiting at transit stop.",
      ]),
      actionPlan: JSON.stringify([
        "Inspect solar charge controller and LiFePO4 battery health.",
        "Clean PV panels and reset dusk-to-dawn photo sensor.",
      ]),
      aiConfidence: 88,
      aiSource: "local-heuristic",
      slaDeadline: computeSlaDeadline("Moderate", hoursAgo(16)),
      createdAt: hoursAgo(16),
      updates: [
        {
          status: "Reported",
          note: "Reported offline solar streetlight at Sunset transit shelter.",
          actorName: "Nora Takahashi",
          actorRole: "Citizen",
          createdAt: hoursAgo(16),
        },
      ],
      pledges: [],
      comments: [],
    },
    {
      title: "Picnic Plastic & Micro-Litter Accumulation in Oakridge Meadow",
      description:
        "Overflowing weekend picnic waste, single-use cups, and wrappers scattered across 60m of meadow grass near the creek bridge.",
      category: "Park Litter",
      severityScore: 41,
      urgencyTier: "Moderate",
      status: "AI Triaged",
      latitude: 37.7705,
      longitude: -122.4401,
      address: "285 Oakridge Meadow Loop",
      neighborhood: "Oakridge Parklands",
      beforeImageUrl: "/samples/park-litter.svg",
      afterImageUrl: null,
      reporterName: "Zoe Patel",
      assignedTeam: "Green Squad Alpha (Community)",
      corroborations: 4,
      verificationVotes: 0,
      ecoImpactSummary:
        "Microplastic soil & creek runoff risk (~9.2 kg CO2e); prime Adopt-a-Spot Eco-Squad mission.",
      co2RiskKg: 9.2,
      safetyPrecautions: JSON.stringify([
        "Wear puncture-resistant gloves and use litter grabbers.",
        "Separate PET bottles and cans into recycling bags.",
      ]),
      actionPlan: JSON.stringify([
        "Activate Adopt-a-Spot Community Eco-Squad cleanup bounty.",
        "Collect and sort recyclables for Parks Dept pickup.",
        "Recommend adding dual-stream bin near bridge.",
      ]),
      aiConfidence: 91,
      aiSource: "local-heuristic",
      slaDeadline: computeSlaDeadline("Moderate", hoursAgo(20)),
      createdAt: hoursAgo(20),
      updates: [
        {
          status: "Reported",
          note: "Weekend park litter photographed near creek bridge.",
          actorName: "Zoe Patel",
          actorRole: "Citizen",
          createdAt: hoursAgo(20),
        },
        {
          status: "AI Triaged",
          note: "Flagged as Adopt-a-Spot Eco-Squad eligible (Moderate, Severity 41).",
          actorName: "GreenConnect Vision AI",
          actorRole: "System AI",
          createdAt: hoursAgo(19.9),
        },
      ],
      pledges: [
        {
          volunteerName: "Zoe Patel",
          squadName: "Green Squad Alpha",
          hoursPledged: 2.0,
          pointsEarned: 220,
          role: "Cleanup Lead",
        },
        {
          volunteerName: "Aarav Sharma",
          squadName: "Green Squad Alpha",
          hoursPledged: 1.5,
          pointsEarned: 175,
          role: "Sorting Specialist",
        },
        {
          volunteerName: "Hannah Kim",
          squadName: "Green Squad Alpha",
          hoursPledged: 1.5,
          pointsEarned: 175,
          role: "Cleanup Volunteer",
        },
      ],
      comments: [
        {
          authorName: "Zoe Patel",
          authorRole: "Eco-Squad Lead",
          content: "Meeting at the bridge Saturday 9 AM—bringing extra gloves and blue bags!",
          createdAt: hoursAgo(12),
        },
      ],
    },
    {
      title: "Blocked Curbside Bioswale Inlet on Market Plaza",
      description:
        "Sandbag remnants and compacted leaves blocking the green infrastructure bioswale inlet curb cut.",
      category: "Clogged Storm Drain",
      severityScore: 31,
      urgencyTier: "Low",
      status: "In Progress",
      latitude: 37.7738,
      longitude: -122.4162,
      address: "240 Market Plaza South",
      neighborhood: "Downtown Civic Core",
      beforeImageUrl: "/samples/clogged-drain-before.svg",
      afterImageUrl: null,
      reporterName: "Samira Haddad",
      assignedTeam: "Green Squad Alpha (Community)",
      corroborations: 2,
      verificationVotes: 0,
      ecoImpactSummary:
        "Reduces green-infrastructure stormwater infiltration (~6.5 kg CO2e runoff impact).",
      co2RiskKg: 6.5,
      safetyPrecautions: JSON.stringify([
        "Use work gloves when lifting wet sediment.",
        "Stay on sidewalk apron away from traffic lane.",
      ]),
      actionPlan: JSON.stringify([
        "Clear compacted leaves and sandbag remnants from curb cut.",
        "Compost organic debris in municipal green bin.",
      ]),
      aiConfidence: 86,
      aiSource: "local-heuristic",
      slaDeadline: computeSlaDeadline("Low", hoursAgo(28)),
      createdAt: hoursAgo(28),
      updates: [
        {
          status: "Reported",
          note: "Bioswale curb inlet blocked.",
          actorName: "Samira Haddad",
          actorRole: "Citizen",
          createdAt: hoursAgo(28),
        },
        {
          status: "In Progress",
          note: "Eco-Squad volunteers started clearing curb cut.",
          actorName: "Samira Haddad",
          actorRole: "Eco-Squad",
          createdAt: hoursAgo(4),
        },
      ],
      pledges: [
        {
          volunteerName: "Samira Haddad",
          squadName: "Civic Bioswale Team",
          hoursPledged: 1.5,
          pointsEarned: 160,
          role: "Drain Clearing",
        },
      ],
      comments: [],
    },
  ];

  for (const item of issuesData) {
    const { updates, pledges, comments, ...issueFields } = item;
    await prisma.issue.create({
      data: {
        ...issueFields,
        safetyPrecautions:
          typeof issueFields.safetyPrecautions === "string"
            ? issueFields.safetyPrecautions
            : JSON.stringify(issueFields.safetyPrecautions),
        actionPlan:
          typeof issueFields.actionPlan === "string"
            ? issueFields.actionPlan
            : JSON.stringify(issueFields.actionPlan),
        updates: { create: updates },
        pledges: { create: pledges },
        comments: { create: comments },
      },
    });
  }

  console.log(`Seeded ${issuesData.length} environmental issues with timelines, pledges, and comments.`);
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
