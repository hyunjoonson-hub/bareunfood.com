import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen import Page
OUT=sys.argv[1]

# 1. Environmental monitoring procedure
p=Page("Doc No. EMP-01  ·  Version 2  ·  Effective 03/02/2026","Environmental Monitoring Procedure: Listeria")
p.fields([
 ("Products covered","Napa cabbage kimchi, radish kimchi and seasoned side dishes. All are ready-to-eat, open to the room before packing, and get no kill step after packing."),
 ("Why this program exists","Our hazard analysis (HA-01) found that contamination of these foods with Listeria monocytogenes from the plant environment is a hazard requiring a preventive control. Our sanitation controls (SAN-03) control it. This procedure checks that they work. 21 CFR 117.135(c)(3); 117.165(a)(3)"),
 ("Test organism","Listeria species (Listeria spp.) for routine swabs. Any Zone 1 positive is also tested for Listeria monocytogenes. 117.165(b)(3)(ii)"),
 ("Laboratory","Example Testing Lab, 100 Example Road, New York, NY"),
 ("Method","The laboratory's validated method for Listeria spp., named on each lab report. 117.165(b)(3)(v), (vi)"),
 ("Basis","FDA draft guidance, Control of Listeria monocytogenes in Ready-To-Eat Foods (January 2017). 117.165(b)(3)(i)"),
],blurkeys=("Laboratory",))
p.h("1. Where and how often we swab   117.165(b)(3)(iii), (iv)")
p.table(["Zone","Area","Example sites (full list on site map, Appendix A)","Sites per round","When"],[
 ["1","Food contact surfaces","Mixing table, seasoning mixer bowl, filling nozzle, packing table, scoops","5","Weekly, during production, at least 3 hours after start-up"],
 ["2","Next to food contact surfaces","Filler frame and control panel, cart handles, scale, packing line guards","5","Weekly, same round as Zone 1"],
 ["3","Farther away, same room","Floor drains, floor under packing line, wall and floor joints, cooler fan guard and drip pan","5","Weekly"],
 ["4","Outside the ready-to-eat room","Hallway to the room, locker room, receiving dock","3","Monthly"],
],[0.08,0.17,0.40,0.12,0.23])
p.p("Sites rotate so that every site on the map is swabbed at least once a month. Swabs are taken with sterile sponges pre-moistened with neutralizing buffer and reach the lab within 24 hours, kept cold.",sz=22)
p.h("2. When a result is positive   117.150(a)(1)(ii); 117.165(b)(3)(vii)")
p.bullets([
 "Zone 1: hold all product made on that line since the last negative Zone 1 round. Test the held product for Listeria monocytogenes. Release only after a negative result and PCQI review. If any has shipped, the PCQI decides whether to recall it under the recall plan (117.139).",
 "Zone 2 or 3: clean and sanitize the site and the area around it. Swab the site and 3 nearby sites. Repeat until 3 rounds in a row are negative.",
 "Zone 4: clean and swab again. Check foot traffic and door practices into the ready-to-eat room.",
 "Same site positive twice in a row: take the equipment apart, find where the germ is living, and repair or replace the part.",
 "Every positive is recorded on Corrective Action Record CA-02.",
])
p.h("3. Records and review")
p.p("Results go into the swab log (EM-LOG) within 1 working day of the lab report. The PCQI reviews swab records within a reasonable time, at this plant within 7 working days. 117.165(a)(4)(ii). Records are kept at least 2 years. 117.315(a)(1)",sz=22)
p.sign([("Prepared by (PCQI)","Name on file"),("Approved by (owner)","Name on file"),("Date","03/02/2026")])
p.finish(f"{OUT}/emp-listeria-p1.webp",1,1)

# 2. Corrective action record
p=Page("Form CA-02  ·  Version 1","Corrective Action Record: Environmental Monitoring Positive")
p.fields([
 ("Site","3-02  Floor drain under packing line"),
 ("Zone","3 (farther away, same room)"),
 ("Swab taken","10/06/2026  10:40"),
 ("Lab result","Listeria spp. POSITIVE, reported 10/08/2026"),
 ("Same round","Zone 1 (5 sites) negative. Zone 2 (5 sites) negative."),
])
p.h("Steps taken   21 CFR 117.150(a)(2)")
p.table(["Step","What we did","Date","Initials"],[
 ["1. Find and fix the problem (a)(2)(i)","Cleaned and sanitized the drain, cover and the floor 3 feet around it. Found a cracked drain cover holding water. Replaced the cover.","10/08, 10/09","S.P."],
 ["2. Check the area","Swabbed 3-02 again and 3 nearby sites (3-01, 3-03, 2-04). All negative.","10/12","S.P."],
 ["3. Confirm","Two more rounds on the same 4 sites. All negative.","10/14, 10/16","S.P."],
 ["4. Evaluate food (a)(2)(iii), (iv)","Zone 3 site, no food contact. Zone 1 and 2 negative in the same round and in the next weekly round. PCQI decided no product hold was needed.","10/16","PCQI"],
 ["5. Stop it happening again (a)(2)(ii)","Drain covers added to the weekly maintenance check. Site 3-02 swabbed every week for 4 weeks from 10/19, logged on EM-LOG, then back to routine rotation.","10/19","PCQI"],
],[0.24,0.50,0.14,0.12],blurcells={(i,3) for i in range(5)})
p.h("Review")
p.p("All corrective actions are recorded and reviewed by the PCQI within 7 working days. 21 CFR 117.150(d); 117.165(a)(4)(i)",sz=22)
p.table(["Same site positive before?","Equipment taken apart?","Closed"],[["No (first positive at 3-02 this year)","Not needed (drain cover replaced)","Yes, 10/19/2026. Follow-up swabs tracked on EM-LOG."]],[0.38,0.38,0.24],sz=21)
p.sign([("Reviewed by (PCQI)","Name on file"),("Date reviewed","10/19/2026")])
p.finish(f"{OUT}/emp-listeria-p2.webp",1,1)

# 3. Importer verification procedure
p=Page("Doc No. IVP-01  ·  Version 3  ·  Effective 02/02/2026","Importer Verification Procedure: Dried Pollock")
p.fields([
 ("Product","Dried Alaska pollock, whole, gutted. Used in seasoned side dishes."),
 ("Country and processor","Republic of Korea. Foreign processor: name and address on file."),
 ("Why this procedure","We are the importer of this fish product. We follow written verification procedures for every lot. 21 CFR 123.12(a)(2)"),
],blurkeys=())
p.h("1. Product specifications   123.12(a)(2)(i)")
p.bullets([
 "Fish are gutted before drying. Any fish over 5 inches that is not gutted is rejected (FDA CPG Sec. 540.650). We also reject the whole lot (our own rule).",
 "Dried to the limit in the foreign processor's HACCP plan. Target value on file.",
 "Free of insects, larvae, filth and signs of decomposition.",
 "Packed in sealed food-grade bags. Each case labeled with the species, processor name, country of origin and lot code.",
 "Label names the fish (pollock) as a food allergen source.",
])
p.h("2. Affirmative steps we take   123.12(a)(2)(ii)")
p.table(["Step","How often","Rule"],[
 ["Get the foreign processor's HACCP and sanitation monitoring records for the lot and review them before the lot is used. We ask for English copies (our own rule).","Every lot","123.12(a)(2)(ii)(A)"],
 ["Keep on file an English copy of the processor's HACCP plan and the processor's written guarantee that the product is processed under 21 CFR Part 123","Checked every year","123.12(a)(2)(ii)(D)"],
 ["Receiving check: open 3 cases at random. Check gutting, insects, labels and packaging","Every lot","Our own check"],
],[0.62,0.18,0.20])
p.h("3. If a lot does not meet the specifications")
p.p("Hold the lot and do not use it. Tell the supplier the same day. Release only when the missing records arrive and pass review. If the fish itself fails, reject and return the whole lot. Record every hold on the lot log (IVP-01-F1).",sz=22)
p.h("4. Records   123.12(c); 123.9")
p.p("Records are in English. Each shows the importer's name and location, the product and lot code, and the date, time and initials of the person who made each entry. Records are kept at least 2 years (dried fish is shelf-stable). 123.9(a), (b)(1)",sz=22)
p.sign([("Written by (import lead)","Name on file"),("Approved by (owner)","Name on file"),("Date","02/02/2026")])
p.finish(f"{OUT}/ivp-pollock-p1.webp",1,1)

# 4. Lot log
p=Page("Form IVP-01-F1  ·  2026","Lot Verification Log: Dried Pollock")
p.fields([("Importer","Example Kimchi Plant (made-up name)"),("Location","00-00 Example Avenue, New York, NY")],blurkeys=("Location",))
p.p("One line per lot. Fill in each entry when it is done, with initials, date and time. A lot is not used until the Result column says Released.",sz=22,color=(85,99,93))
p.table(["Lot code","Arrived","Processor HACCP and sanitation records","Receiving check","Result","Initials, date, time of each entry"],[
 ["KP-2609-114","09/14 08:40","Received 09/12. Reviewed, complete.","3 cases opened. Gutted. No insects. Labels OK.","Released","J.L. 09/12 15:10 (records review); J.L. 09/14 09:20 (check)"],
 ["KP-2610-031","10/05 09:15","Not received by arrival.","3 cases opened. Gutted. No insects. Labels OK.","HELD. Records arrived and reviewed 10/07. Released 10/07.","J.L. 10/05 09:40 (check); J.L. 10/07 14:05 (records review, release)"],
 ["KP-2611-207","11/16 08:55","Received 11/13. Reviewed, complete.","3 cases opened. 2 fish in one case not gutted, about 7 inches long.","REJECTED. Whole lot held. Supplier told 11/16. Returned 11/20.","J.L. 11/13 16:00 (records review); J.L. 11/16 09:30 (check, hold); J.L. 11/20 10:30 (return)"],
 ["KP-2612-052","12/07 09:05","Received 12/04. Reviewed, complete.","6 cases opened (follow-up to KP-2611-207). Gutted. No insects. Labels OK.","Released","J.L. 12/04 15:30 (records review); J.L. 12/07 11:40 (check)"],
],[0.14,0.10,0.19,0.20,0.18,0.19],blurcells={(i,5) for i in range(4)})
p.h("Yearly file check   123.12(a)(2)(ii)(D)")
p.table(["Item","On file","Checked"],[
 ["English copy of the foreign processor's HACCP plan","Yes, version dated 01/2026","02/02/2026"],
 ["Processor's written guarantee (Part 123)","Yes, signed 01/2026","02/02/2026"],
],[0.50,0.28,0.22],blurcells={(0,1),(1,1)})
p.h("Follow-up on the rejected lot")
p.p("Lot KP-2611-207: supplier sent photos of its gutting step and a corrected procedure on 11/24. The next 2 lots will be checked by opening 6 cases instead of 3.",sz=22)
p.sign([("Reviewed by (owner)","Name on file"),("Date reviewed","12/08/2026")])
p.finish(f"{OUT}/ivp-pollock-p2.webp",1,1)
