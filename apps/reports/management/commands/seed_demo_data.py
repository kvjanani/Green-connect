"""Management command to seed realistic GreenConnect demo data."""
from datetime import timedelta
from io import BytesIO
import os

from django.conf import settings
from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone
from django.utils.crypto import get_random_string
from PIL import Image, ImageDraw

from apps.accounts.models import CustomUser
from apps.departments.models import Department, IssueCategory, RoutingRule
from apps.notifications.models import Notification
from apps.reports.models import (
    AIAnalysis,
    Comment,
    InternalNote,
    Report,
    ReportAssignment,
    ReportImage,
    ReportStatusHistory,
    ReportUpdate,
    ResolutionFeedback,
    SupportVote,
)
from apps.reports.priority_service import recalculate_report_priority


def _make_placeholder_image(filename, title, bg_rgb, accent_rgb):
    """Generate a clean environmental issue placeholder PNG using Pillow."""
    img = Image.new("RGB", (800, 500), color=bg_rgb)
    draw = ImageDraw.Draw(img)

    # Subtle geometric landscape / badge illustration
    draw.rectangle([0, 360, 800, 500], fill=accent_rgb)
    draw.ellipse([580, 50, 720, 190], fill=(255, 255, 255))
    draw.rectangle([48, 48, 752, 452], outline=(255, 255, 255), width=4)
    draw.rectangle([72, 160, 520, 290], fill=(255, 255, 255))
    draw.text((92, 190), "GreenConnect Field Evidence", fill=(20, 83, 45))
    draw.text((92, 225), title[:48], fill=(31, 41, 55))

    buf = BytesIO()
    img.save(buf, format="PNG")
    return ContentFile(buf.getvalue(), name=filename)


class Command(BaseCommand):
    help = "Seed realistic GreenConnect departments, categories, routing rules, users, and 14 environmental reports."

    def add_arguments(self, parser):
        parser.add_argument(
            "--reset",
            action="store_true",
            help="Skip if demo reports already exist unless --reset is passed.",
        )

    def handle(self, *args, **options):
        if not settings.DEBUG:
            raise CommandError(
                "seed_demo_data cannot run when DEBUG=False. Demo seeding is restricted to local development."
            )

        self.stdout.write("Seeding GreenConnect demo data...")

        # 1. Departments
        departments_spec = [
            ("Sanitation Department", "SAN", "Handles municipal waste bins, solid waste collection, and illegal dumping.", "sanitation@greenconnect.local", 48),
            ("Water Works Department", "WAT", "Repairs water main leaks, broken hydrants, and municipal water pipe damage.", "waterworks@greenconnect.local", 24),
            ("Drainage Department", "DRN", "Clears blocked storm drains, culverts, and open sewage overflows.", "drainage@greenconnect.local", 24),
            ("Parks and Forestry Department", "PRK", "Maintains urban canopy, clears fallen trees, and protects green spaces.", "forestry@greenconnect.local", 48),
            ("Environmental Health Department", "ENV", "Monitors air emissions, hazardous fumes, and municipal noise compliance.", "envhealth@greenconnect.local", 36),
            ("Municipal Cleaning Department", "CLN", "Manages street sweeping, sidewalk sanitation, and public litter control.", "cleaning@greenconnect.local", 72),
        ]
        departments = {}
        for name, code, desc, email, sla in departments_spec:
            dept, _ = Department.objects.get_or_create(
                code=code,
                defaults={
                    "name": name,
                    "description": desc,
                    "contact_email": email,
                    "contact_phone": "+1-555-0100",
                    "sla_hours": sla,
                    "is_active": True,
                },
            )
            departments[code] = dept

        # 2. Categories (all 10 required)
        categories_spec = [
            ("Waste Management", "waste", "bi-trash3-fill", "#15803d", 3, "SAN", 1, "Overflowing public bins and missed solid waste pickups."),
            ("Illegal Dumping", "waste", "bi-exclamation-triangle-fill", "#b45309", 4, "SAN", 2, "Unauthorized dumping of bulk trash, construction debris, or hazardous items."),
            ("Water Leakage", "water", "bi-droplet-fill", "#0284c7", 3, "WAT", 3, "Burst pipes, street water leaks, or leaking municipal valves."),
            ("Blocked Drainage", "drainage", "bi-water", "#0369a1", 3, "DRN", 4, "Clogged storm drains causing standing water or street flooding."),
            ("Air Pollution", "air", "bi-cloud-haze2-fill", "#4b5563", 4, "ENV", 5, "Open waste burning, heavy smoke plumes, or chemical odors."),
            ("Noise Pollution", "noise", "bi-volume-up-fill", "#7c3aed", 2, "ENV", 6, "Excessive commercial, industrial, or after-hours construction noise."),
            ("Damaged Trees", "trees", "bi-tree-fill", "#166534", 3, "PRK", 7, "Fallen branches, uprooted street trees, or damaged park foliage."),
            ("Street Cleanliness", "cleanliness", "bi-stars", "#0d9488", 2, "CLN", 8, "Littered sidewalks, soiled alleys, and public plaza upkeep."),
            ("Open Sewage", "drainage", "bi-shield-exclamation", "#dc2626", 4, "DRN", 9, "Exposed sewage lines or manhole overflows posing health risks."),
            ("Other", "other", "bi-geo-alt-fill", "#475569", 2, "CLN", 10, "Other community environmental hazards not listed above."),
        ]
        categories = {}
        for name, ai_key, icon, color, weight, dept_code, order, desc in categories_spec:
            cat, _ = IssueCategory.objects.get_or_create(
                name=name,
                defaults={
                    "ai_key": ai_key,
                    "icon_class": icon,
                    "color_hex": color,
                    "base_severity_weight": weight,
                    "default_department": departments[dept_code],
                    "display_order": order,
                    "description": desc,
                    "is_active": True,
                },
            )
            categories[name] = cat

        # 3. Default Routing Rules
        rules_spec = [
            ("Waste Management -> Sanitation", "Waste Management", "SAN", "medium", 0, "", 10),
            ("Illegal Dumping -> Sanitation", "Illegal Dumping", "SAN", "high", 10, "dump,construction,tire,chemical", 15),
            ("Water Leakage -> Water Works", "Water Leakage", "WAT", "medium", 5, "burst,main,hydrant", 20),
            ("Blocked Drainage -> Drainage", "Blocked Drainage", "DRN", "high", 5, "", 25),
            ("Open Sewage -> Drainage (Urgent)", "Open Sewage", "DRN", "urgent", 15, "", 30),
            ("Damaged Trees -> Parks & Forestry", "Damaged Trees", "PRK", "medium", 0, "", 35),
            ("Air Pollution -> Environmental Health", "Air Pollution", "ENV", "high", 10, "smoke,toxic,fumes", 40),
            ("Noise Pollution -> Environmental Health", "Noise Pollution", "ENV", "low", 0, "", 45),
            ("Street Cleanliness -> Municipal Cleaning", "Street Cleanliness", "CLN", "low", 0, "", 50),
        ]
        for rname, cname, dcode, min_prio, boost, kw, order in rules_spec:
            RoutingRule.objects.get_or_create(
                name=rname,
                defaults={
                    "category": categories[cname],
                    "department": departments[dcode],
                    "min_priority": min_prio,
                    "priority_boost": boost,
                    "keywords": kw,
                    "rule_order": order,
                    "is_active": True,
                },
            )

        # 4. Demo Users (1 Admin, 2 Staff, 3 Citizens)
        # Passwords come from local .env overrides or are generated randomly per local run.
        admin_password = os.getenv("DEMO_ADMIN_PASSWORD") or get_random_string(16)
        staff_password = os.getenv("DEMO_STAFF_PASSWORD") or get_random_string(16)
        citizen_password = os.getenv("DEMO_CITIZEN_PASSWORD") or get_random_string(16)
        generated_notes = []

        admin_user, created = CustomUser.objects.get_or_create(
            username="admin_gc",
            defaults={
                "email": "admin@greenconnect.local",
                "first_name": "Avery",
                "last_name": "Morgan",
                "role": CustomUser.ROLE_ADMIN,
                "is_staff": True,
                "is_superuser": True,
            },
        )
        if created:
            admin_user.set_password(admin_password)
            admin_user.save()
            if not os.getenv("DEMO_ADMIN_PASSWORD"):
                generated_notes.append(f"admin_gc: {admin_password}")
        admin_user.profile.city = "Greenfield"
        admin_user.profile.neighborhood = "Civic Center"
        admin_user.profile.save()

        staff_1, created = CustomUser.objects.get_or_create(
            username="staff_sanitation",
            defaults={
                "email": "elena.sanitation@greenconnect.local",
                "first_name": "Elena",
                "last_name": "Vargas",
                "role": CustomUser.ROLE_STAFF,
            },
        )
        if created:
            staff_1.set_password(staff_password)
            staff_1.save()
            if not os.getenv("DEMO_STAFF_PASSWORD"):
                generated_notes.append(f"staff_sanitation: {staff_password}")
        staff_1.profile.department = departments["SAN"]
        staff_1.profile.city = "Greenfield"
        staff_1.profile.save()

        staff_2, created = CustomUser.objects.get_or_create(
            username="staff_water",
            defaults={
                "email": "marcus.water@greenconnect.local",
                "first_name": "Marcus",
                "last_name": "Reed",
                "role": CustomUser.ROLE_STAFF,
            },
        )
        if created:
            staff_2.set_password(staff_password)
            staff_2.save()
            if not os.getenv("DEMO_STAFF_PASSWORD"):
                generated_notes.append(f"staff_water: {staff_password}")
        staff_2.profile.department = departments["WAT"]
        staff_2.profile.city = "Greenfield"
        staff_2.profile.save()

        citizens = []
        citizen_specs = [
            ("citizen_maya", "maya.patel@example.com", "Maya", "Patel", "Riverside Ward"),
            ("citizen_liam", "liam.chen@example.com", "Liam", "Chen", "Oakwood District"),
            ("citizen_sofia", "sofia.rivera@example.com", "Sofia", "Rivera", "Meadowbrook"),
        ]
        for uname, email, fn, ln, hood in citizen_specs:
            user, created = CustomUser.objects.get_or_create(
                username=uname,
                defaults={
                    "email": email,
                    "first_name": fn,
                    "last_name": ln,
                    "role": CustomUser.ROLE_CITIZEN,
                },
            )
            if created:
                user.set_password(citizen_password)
                user.save()
                if not os.getenv("DEMO_CITIZEN_PASSWORD"):
                    generated_notes.append(f"{uname}: {citizen_password}")
            user.profile.neighborhood = hood
            user.profile.city = "Greenfield"
            user.profile.save()
            citizens.append(user)

        if generated_notes:
            self.stdout.write("Generated local demo account passwords (store locally, never commit):")
            for line in generated_notes:
                self.stdout.write(f"  {line}")

        if Report.objects.exists() and not options["reset"]:
            self.stdout.write(self.style.SUCCESS("Demo users, departments, and categories verified (reports already exist)."))
            return

        if options["reset"]:
            Report.objects.all().delete()

        # 5. 14 Realistic Environmental Reports across statuses, priorities, and dates
        now = timezone.now()
        reports_data = [
            {
                "title": "Overflowing waste bins outside Central Market",
                "description": "Three public municipal waste bins have been overflowing for two days, attracting pests and spilling plastic onto the pedestrian walkway.",
                "category": "Waste Management",
                "reporter": citizens[0],
                "dept": "SAN",
                "assignee": staff_1,
                "status": Report.STATUS_IN_PROGRESS,
                "severity": "high",
                "priority": "high",
                "address": "142 Market Plaza, Riverside Ward",
                "lat": 37.779500,
                "lng": -122.418200,
                "days_ago": 3,
                "votes": [citizens[1], citizens[2]],
                "bg": (220, 252, 231),
                "accent": (21, 128, 61),
            },
            {
                "title": "Illegal dumping of construction debris near Riverbank Trail",
                "description": "Broken concrete slabs, old tires, and drywall bags were dumped overnight beside the protected creek access path.",
                "category": "Illegal Dumping",
                "reporter": citizens[1],
                "dept": "SAN",
                "assignee": staff_1,
                "status": Report.STATUS_ASSIGNED,
                "severity": "critical",
                "priority": "urgent",
                "address": "890 Creekside Access Rd, Oakwood",
                "lat": 37.771200,
                "lng": -122.432100,
                "days_ago": 2,
                "votes": [citizens[0], citizens[2]],
                "bg": (254, 243, 199),
                "accent": (180, 83, 9),
            },
            {
                "title": "Major water main leak flooding Pine Street intersection",
                "description": "Clean water is steadily gushing out of a crack in the pavement near the corner hydrant, wasting hundreds of gallons per hour.",
                "category": "Water Leakage",
                "reporter": citizens[2],
                "dept": "WAT",
                "assignee": staff_2,
                "status": Report.STATUS_IN_PROGRESS,
                "severity": "critical",
                "priority": "urgent",
                "address": "310 Pine Street & 4th Ave",
                "lat": 37.784100,
                "lng": -122.409500,
                "days_ago": 1,
                "votes": [citizens[0], citizens[1]],
                "bg": (224, 242, 254),
                "accent": (2, 132, 199),
            },
            {
                "title": "Blocked storm drain causing standing water by Elementary School",
                "description": "Leaves and silt have completely clogged the roadside catch basin, leaving deep puddles where students cross.",
                "category": "Blocked Drainage",
                "reporter": citizens[0],
                "dept": "DRN",
                "assignee": None,
                "status": Report.STATUS_RESOLVED,
                "severity": "high",
                "priority": "high",
                "address": "75 Maple Grove Ave, Meadowbrook",
                "lat": 37.768900,
                "lng": -122.425800,
                "days_ago": 12,
                "resolved_days_ago": 9,
                "votes": [citizens[1]],
                "bg": (207, 250, 254),
                "accent": (3, 105, 161),
            },
            {
                "title": "Open sewage manhole overflow behind Cedar Lane",
                "description": "Sewage water is backing up from an uncovered utility manhole with strong odor near residential apartments.",
                "category": "Open Sewage",
                "reporter": citizens[1],
                "dept": "DRN",
                "assignee": None,
                "status": Report.STATUS_ASSIGNED,
                "severity": "critical",
                "priority": "urgent",
                "address": "24 Cedar Lane Alley",
                "lat": 37.775800,
                "lng": -122.412900,
                "days_ago": 1,
                "votes": [citizens[0], citizens[2]],
                "bg": (254, 226, 226),
                "accent": (220, 38, 38),
            },
            {
                "title": "Uprooted oak tree branch blocking bike lane",
                "description": "After last night's wind gust, a large split oak limb fell across the eastbound greenway bike path.",
                "category": "Damaged Trees",
                "reporter": citizens[2],
                "dept": "PRK",
                "assignee": None,
                "status": Report.STATUS_RESOLVED,
                "severity": "medium",
                "priority": "medium",
                "address": "Greenway Mile 3, Elm Park",
                "lat": 37.766200,
                "lng": -122.441000,
                "days_ago": 16,
                "resolved_days_ago": 14,
                "votes": [citizens[0]],
                "bg": (220, 252, 231),
                "accent": (22, 101, 52),
            },
            {
                "title": "Black smoke from open waste burning in industrial lot",
                "description": "Pallets and plastic wrapping are being burned in an unpermitted drum behind the warehouse, sending thick smoke toward homes.",
                "category": "Air Pollution",
                "reporter": citizens[0],
                "dept": "ENV",
                "assignee": None,
                "status": Report.STATUS_AI_REVIEWED,
                "severity": "high",
                "priority": "high",
                "address": "502 Foundry Way, East District",
                "lat": 37.772900,
                "lng": -122.398400,
                "days_ago": 2,
                "votes": [citizens[1], citizens[2]],
                "bg": (243, 244, 246),
                "accent": (75, 85, 99),
            },
            {
                "title": "Continuous loud diesel generator noise after midnight",
                "description": "An unbaffled backup generator runs every night from 11 PM to 5 AM beside residential windows.",
                "category": "Noise Pollution",
                "reporter": citizens[1],
                "dept": "ENV",
                "assignee": None,
                "status": Report.STATUS_NEEDS_MORE_INFO,
                "severity": "medium",
                "priority": "medium",
                "address": "118 Harbor Blvd",
                "lat": 37.788200,
                "lng": -122.421100,
                "days_ago": 5,
                "votes": [],
                "bg": (237, 233, 254),
                "accent": (124, 58, 237),
            },
            {
                "title": "Heavy litter accumulation along Transit Bus Stop 12",
                "description": "Food wrappers, beverage bottles, and cardboard boxes have piled up around the bus shelter bench.",
                "category": "Street Cleanliness",
                "reporter": citizens[2],
                "dept": "CLN",
                "assignee": None,
                "status": Report.STATUS_CLOSED,
                "severity": "low",
                "priority": "low",
                "address": "600 Grand Ave Bus Shelter",
                "lat": 37.781400,
                "lng": -122.429500,
                "days_ago": 21,
                "resolved_days_ago": 19,
                "votes": [citizens[0]],
                "bg": (204, 251, 241),
                "accent": (13, 148, 136),
            },
            {
                "title": "Broken water meter box leaking onto sidewalk",
                "description": "A cracked municipal meter cover is pooling water across the sidewalk and creating a slippery algae patch.",
                "category": "Water Leakage",
                "reporter": citizens[0],
                "dept": "WAT",
                "assignee": staff_2,
                "status": Report.STATUS_RESOLVED,
                "severity": "medium",
                "priority": "medium",
                "address": "412 Birchwood Terrace",
                "lat": 37.773800,
                "lng": -122.435200,
                "days_ago": 10,
                "resolved_days_ago": 8,
                "votes": [citizens[2]],
                "bg": (224, 242, 254),
                "accent": (2, 132, 199),
            },
            {
                "title": "Abandoned household appliances dumped on corner",
                "description": "Two broken refrigerators and scrap metal were left on the sidewalk curb.",
                "category": "Illegal Dumping",
                "reporter": citizens[1],
                "dept": "SAN",
                "assignee": staff_1,
                "status": Report.STATUS_CLOSED,
                "severity": "high",
                "priority": "high",
                "address": "94 Sycamore Street",
                "lat": 37.764100,
                "lng": -122.416700,
                "days_ago": 18,
                "resolved_days_ago": 15,
                "votes": [citizens[0], citizens[2]],
                "bg": (254, 243, 199),
                "accent": (180, 83, 9),
            },
            {
                "title": "Leaning street tree after soil erosion near curb",
                "description": "Soil washed away around the root flare of a tall street tree, causing it to tilt toward overhead lines.",
                "category": "Damaged Trees",
                "reporter": citizens[2],
                "dept": "PRK",
                "assignee": None,
                "status": Report.STATUS_SUBMITTED,
                "severity": "high",
                "priority": "high",
                "address": "225 Laurel Ridge Rd",
                "lat": 37.769500,
                "lng": -122.406300,
                "days_ago": 1,
                "votes": [citizens[0]],
                "bg": (220, 252, 231),
                "accent": (22, 101, 52),
            },
            {
                "title": "Community garden compost bin overflowing onto path",
                "description": "Uncollected green waste bags beside the public park gate are attracting flies.",
                "category": "Waste Management",
                "reporter": citizens[0],
                "dept": "SAN",
                "assignee": staff_1,
                "status": Report.STATUS_ASSIGNED,
                "severity": "low",
                "priority": "low",
                "address": "18 Willow Park Entrance",
                "lat": 37.786000,
                "lng": -122.437500,
                "days_ago": 4,
                "votes": [],
                "bg": (220, 252, 231),
                "accent": (21, 128, 61),
            },
            {
                "title": "Suspected chemical sheen in stormwater runoff channel",
                "description": "Iridescent oily film observed along the concrete drainage channel after delivery trucks washed out nearby.",
                "category": "Other",
                "reporter": citizens[1],
                "dept": "ENV",
                "assignee": None,
                "status": Report.STATUS_IN_PROGRESS,
                "severity": "high",
                "priority": "high",
                "address": "710 Canal Service Road",
                "lat": 37.761500,
                "lng": -122.423400,
                "days_ago": 3,
                "votes": [citizens[0], citizens[2]],
                "bg": (226, 232, 240),
                "accent": (71, 85, 105),
            },
        ]

        created_reports = []
        for idx, item in enumerate(reports_data, start=1):
            cat = categories[item["category"]]
            dept = departments[item["dept"]]
            created_dt = now - timedelta(days=item["days_ago"])
            resolved_dt = (
                now - timedelta(days=item["resolved_days_ago"])
                if item.get("resolved_days_ago") is not None
                else None
            )

            ai_record = AIAnalysis.objects.create(
                category=cat.ai_key,
                confidence=84.5 if item["severity"] in ("high", "critical") else 76.0,
                severity=item["severity"],
                priority=item["priority"],
                suggested_department=dept.name,
                summary=f"Demo AI Mode triage: {item['title']} classified under {cat.name} with {item['severity']} severity.",
                recommended_action=f"Dispatch {dept.name} crew for site inspection and remediation.",
                requires_human_review=item["severity"] in ("high", "critical"),
                is_demo_mode=True,
                model_name="demo-rule-engine",
            )

            report = Report.objects.create(
                title=item["title"],
                description=item["description"],
                category=cat,
                reporter=item["reporter"],
                assigned_department=dept,
                assigned_to=item["assignee"],
                status=item["status"],
                priority=item["priority"],
                ai_analysis=ai_record,
                observed_at=created_dt - timedelta(hours=2),
                address=item["address"],
                latitude=item["lat"],
                longitude=item["lng"],
                target_resolution_date=created_dt + timedelta(hours=dept.sla_hours),
                resolved_at=resolved_dt,
                resolution_notes=(
                    "Field crew completed cleanup, verified site safety, and uploaded resolution photo evidence."
                    if resolved_dt
                    else ""
                ),
            )
            # Backdate created_at for realistic historical analytics
            Report.objects.filter(pk=report.pk).update(created_at=created_dt)
            report.refresh_from_db()

            # Attach demo evidence image
            img_file = _make_placeholder_image(
                f"demo_report_{idx}.png",
                item["title"],
                item["bg"],
                item["accent"],
            )
            ReportImage.objects.create(
                report=report,
                image=img_file,
                image_type=ReportImage.TYPE_EVIDENCE,
                caption="Citizen submitted field photo",
                uploaded_by=item["reporter"],
            )

            if resolved_dt:
                after_img = _make_placeholder_image(
                    f"demo_after_{idx}.png",
                    f"Resolved: {item['title']}",
                    (220, 252, 231),
                    (16, 185, 129),
                )
                ReportImage.objects.create(
                    report=report,
                    image=after_img,
                    image_type=ReportImage.TYPE_AFTER,
                    caption="After resolution verification",
                    uploaded_by=item["assignee"] or admin_user,
                )

            # Support votes
            for voter in item["votes"]:
                SupportVote.objects.get_or_create(report=report, user=voter)
            report.support_count = report.support_votes.count()
            report.save(update_fields=["support_count"])
            recalculate_report_priority(report, save=True)

            # Status history
            ReportStatusHistory.objects.create(
                report=report,
                from_status="",
                to_status=Report.STATUS_SUBMITTED,
                changed_by=item["reporter"],
                note="Initial citizen submission.",
            )
            if item["status"] != Report.STATUS_SUBMITTED:
                ReportStatusHistory.objects.create(
                    report=report,
                    from_status=Report.STATUS_SUBMITTED,
                    to_status=item["status"],
                    changed_by=item["assignee"] or admin_user,
                    note=f"Routed to {dept.name} ({report.get_status_display()}).",
                )

            if item["assignee"]:
                ReportAssignment.objects.create(
                    report=report,
                    department=dept,
                    assigned_to=item["assignee"],
                    assigned_by=admin_user,
                    note="Assigned via demo seed.",
                )

            if item["status"] in (Report.STATUS_IN_PROGRESS, Report.STATUS_RESOLVED, Report.STATUS_CLOSED):
                ReportUpdate.objects.create(
                    report=report,
                    author=item["assignee"] or admin_user,
                    title="Field Crew Update",
                    message=(
                        "Site work completed and verified clear."
                        if resolved_dt
                        else "Inspection team dispatched to site; remediation underway."
                    ),
                    is_public=True,
                )

            if item["assignee"]:
                InternalNote.objects.create(
                    report=report,
                    author=item["assignee"],
                    note="Internal dispatch note: verified equipment availability and crew route.",
                )

            created_reports.append(report)

        # Comments & Feedback
        Comment.objects.create(
            report=created_reports[0],
            author=citizens[1],
            body="Walked past this morning—waste is spilling onto the bike curb as well. Thanks for reporting!",
        )
        Comment.objects.create(
            report=created_reports[2],
            author=citizens[0],
            body="Water pressure on 4th Ave dropped slightly too. Glad Water Works is already on site.",
        )
        ResolutionFeedback.objects.create(
            report=created_reports[3],
            citizen=citizens[0],
            rating=5,
            feedback_text="Drain was cleared before the next rainstorm. Very fast turnaround!",
        )

        # Sample Notifications
        Notification.objects.create(
            recipient=citizens[0],
            report=created_reports[3],
            notification_type=Notification.TYPE_RESOLVED,
            title=f"Issue resolved: {created_reports[3].short_tracking_code}",
            message="Your blocked storm drain report has been resolved by Drainage Department.",
            link=created_reports[3].get_absolute_url(),
        )
        Notification.objects.create(
            recipient=citizens[1],
            report=created_reports[7],
            notification_type=Notification.TYPE_MORE_INFO,
            title=f"More info requested on {created_reports[7].short_tracking_code}",
            message="Please share the exact unit number or audio clip timing for acoustic inspection.",
            link=created_reports[7].get_absolute_url(),
        )
        Notification.objects.create(
            recipient=staff_1,
            report=created_reports[1],
            notification_type=Notification.TYPE_ASSIGNED,
            title=f"Urgent assignment: {created_reports[1].short_tracking_code}",
            message="Illegal dumping near Riverbank Trail requires Sanitation inspection.",
            link=f"/staff/reports/{created_reports[1].tracking_id}/",
        )

        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded {Department.objects.count()} departments, "
                f"{IssueCategory.objects.count()} categories, "
                f"{RoutingRule.objects.count()} routing rules, "
                f"{CustomUser.objects.count()} users, and "
                f"{Report.objects.count()} reports."
            )
        )
