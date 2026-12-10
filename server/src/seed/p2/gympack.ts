/** More gym exercises (Part 17.2 M15: 120 rows). slug|name en|name bn|muscle|equipment|cues (en~bn;...)|mistakes (en~bn;...) */
import { l } from '../../common';

const RAW = `
decline-bench|Decline bench press|ডিক্লাইন বেঞ্চ প্রেস|CHEST|BARBELL|Feet locked under the pad~প্যাডের নিচে পা আটকান;Lower to the lower chest~বুকের নিচের দিকে নামান|Bouncing off the chest~বুক থেকে লাফানো
incline-bench|Incline barbell press|ইনক্লাইন বারবেল প্রেস|CHEST|BARBELL|Bench at 30 to 45 degrees~বেঞ্চ ৩০-৪৫ ডিগ্রি;Touch the upper chest~বুকের উপরের অংশ ছুঁন|Lifting the hips~কোমর তোলা
db-bench|Dumbbell bench press|ডাম্বেল বেঞ্চ প্রেস|CHEST|DUMBBELL|Wrists over elbows~কবজি কনুইয়ের উপরে;Lower slowly~ধীরে নামান|Dumbbells drifting apart~ডাম্বেল দূরে সরে যাওয়া
db-fly|Dumbbell fly|ডাম্বেল ফ্লাই|CHEST|DUMBBELL|Soft elbows, wide arc~কনুই নরম, চওড়া বৃত্ত;Stop at chest level~বুকের সমান থামুন|Going too deep~বেশি নিচে নামা
pec-deck|Pec deck machine|পেক ডেক মেশিন|CHEST|MACHINE|Elbows at shoulder height~কনুই কাঁধের সমান;Squeeze for a second~এক সেকেন্ড চাপুন|Shoulders rolling forward~কাঁধ সামনে গড়ানো
chest-press-machine|Chest press machine|চেস্ট প্রেস মেশিন|CHEST|MACHINE|Handles at mid-chest~হাতল বুকের মাঝে;Back flat on the pad~পিঠ প্যাডে সমান|Locking the elbows hard~কনুই জোরে লক করা
cable-crossover-low|Low-to-high cable fly|লো-টু-হাই কেবল ফ্লাই|CHEST|CABLE|Bring hands up to eye level~হাত চোখের উচ্চতায় আনুন;Keep a slight lean~সামান্য ঝুঁকে থাকুন|Bending the elbows too much~কনুই বেশি ভাঁজ
dips-chest|Parallel bar dips|প্যারালাল বার ডিপ|CHEST|BODYWEIGHT|Lean slightly forward~সামান্য সামনে ঝুঁকুন;Lower until the upper arm is level~বাহু সমান হওয়া পর্যন্ত নামুন|Dropping too low~বেশি নিচে নামা
landmine-press|Landmine press|ল্যান্ডমাইন প্রেস|CHEST|BARBELL|Press up and forward~উপরে ও সামনে ঠেলুন;Brace the core~পেট শক্ত রাখুন|Arching the back~পিঠ বাঁকানো
svend-press|Plate squeeze press|প্লেট স্কুইজ প্রেস|CHEST|PLATE|Squeeze the plate hard~প্লেট জোরে চাপুন;Press straight out~সোজা সামনে ঠেলুন|Letting the squeeze go~চাপ ছেড়ে দেওয়া
barbell-row|Barbell row|বারবেল রো|BACK|BARBELL|Hinge to 45 degrees~৪৫ ডিগ্রি ঝুঁকুন;Pull to the belly button~নাভির দিকে টানুন|Standing up during the pull~টানার সময় উঠে দাঁড়ানো
t-bar-row|T-bar row|টি-বার রো|BACK|BARBELL|Chest up, back flat~বুক উঁচু, পিঠ সমান;Elbows close~কনুই কাছে|Rounding the back~পিঠ গোল করা
chest-supported-row|Chest-supported row|চেস্ট-সাপোর্টেড রো|BACK|DUMBBELL|Chest on the incline bench~ইনক্লাইন বেঞ্চে বুক;Pull elbows back~কনুই পেছনে টানুন|Lifting the chest off~বুক তুলে নেওয়া
machine-row|Machine row|মেশিন রো|BACK|MACHINE|Sit tall~সোজা বসুন;Squeeze the shoulder blades~কাঁধের হাড় চাপুন|Shrugging~কাঁধ ঝাঁকানো
close-grip-pulldown|Close-grip pulldown|ক্লোজ-গ্রিপ পুলডাউন|BACK|MACHINE|Pull to the upper chest~বুকের উপরে টানুন;Control the return~ফেরার সময় নিয়ন্ত্রণ|Swinging the body~শরীর দোলানো
straight-arm-pulldown|Straight-arm pulldown|স্ট্রেইট-আর্ম পুলডাউন|BACK|CABLE|Arms nearly straight~হাত প্রায় সোজা;Pull to the thighs~উরুর দিকে টানুন|Bending the elbows~কনুই ভাঁজ করা
chin-up|Chin-up|চিন-আপ|BACK|BODYWEIGHT|Palms facing you~তালু নিজের দিকে;Full range~পুরো দূরত্ব|Half reps~আধা রেপ
inverted-row|Inverted row|ইনভার্টেড রো|BACK|BODYWEIGHT|Body straight like a plank~শরীর প্ল্যাংকের মতো সোজা;Chest to the bar~বুক বারের দিকে|Hips dropping~কোমর ঝুলে পড়া
rack-pull|Rack pull|র‍্যাক পুল|BACK|BARBELL|Bar starts at knee height~বার হাঁটুর উচ্চতা থেকে;Lock out with the hips~কোমর দিয়ে সোজা হন|Leaning back at the top~উপরে পেছনে হেলা
back-extension|Back extension|ব্যাক এক্সটেনশন|BACK|MACHINE|Hinge at the hips~কোমর থেকে ঝুঁকুন;Stop when the body is straight~শরীর সোজা হলে থামুন|Over-arching at the top~উপরে বেশি বাঁকানো
shrug|Dumbbell shrug|ডাম্বেল শ্রাগ|BACK|DUMBBELL|Lift straight up~সোজা উপরে তুলুন;Pause at the top~উপরে থামুন|Rolling the shoulders~কাঁধ ঘোরানো
good-morning-bar|Barbell good morning|বারবেল গুড মর্নিং|BACK|BARBELL|Soft knees~হাঁটু নরম;Flat back throughout~পুরো সময় পিঠ সমান|Too much weight~বেশি ওজন
front-squat|Front squat|ফ্রন্ট স্কোয়াট|LEGS|BARBELL|Elbows high~কনুই উঁচু;Sit straight down~সোজা নিচে বসুন|Elbows dropping~কনুই নেমে যাওয়া
hack-squat|Hack squat machine|হ্যাক স্কোয়াট মেশিন|LEGS|MACHINE|Feet mid-platform~পা প্ল্যাটফর্মের মাঝে;Control the depth~গভীরতা নিয়ন্ত্রণ|Heels lifting~গোড়ালি ওঠা
bulgarian-split|Bulgarian split squat|বুলগেরিয়ান স্প্লিট স্কোয়াট|LEGS|DUMBBELL|Back foot on a bench~পেছনের পা বেঞ্চে;Drop the back knee~পেছনের হাঁটু নামান|Front knee caving in~সামনের হাঁটু ভেতরে ঢোকা
step-up-db|Dumbbell step-up|ডাম্বেল স্টেপ-আপ|LEGS|DUMBBELL|Whole foot on the box~পুরো পা বাক্সে;Drive through the heel~গোড়ালিতে চাপ দিন|Pushing off the back foot~পেছনের পা দিয়ে ঠেলা
sumo-deadlift|Sumo deadlift|সুমো ডেডলিফট|LEGS|BARBELL|Wide stance, hands inside~চওড়া পা, হাত ভেতরে;Push the floor apart~মেঝে দুই দিকে ঠেলুন|Hips shooting up first~আগে কোমর উঠে যাওয়া
trap-bar-deadlift|Trap bar deadlift|ট্র্যাপ বার ডেডলিফট|LEGS|BARBELL|Stand in the centre~মাঝে দাঁড়ান;Push through the legs~পা দিয়ে ঠেলুন|Rounding the back~পিঠ গোল করা
smith-squat|Smith machine squat|স্মিথ মেশিন স্কোয়াট|LEGS|MACHINE|Feet slightly forward~পা সামান্য সামনে;Controlled depth~নিয়ন্ত্রিত গভীরতা|Knees past toes with heels up~গোড়ালি তুলে হাঁটু সামনে
seated-calf|Seated calf raise|সিটেড কাফ রেইজ|LEGS|MACHINE|Pad on the lower thighs~প্যাড উরুর নিচে;Full stretch~পুরো টান|Short bouncing reps~ছোট লাফানো রেপ
hip-abduction|Hip abduction machine|হিপ অ্যাবডাকশন মেশিন|GLUTES|MACHINE|Sit tall~সোজা বসুন;Push knees out slowly~ধীরে হাঁটু বাইরে ঠেলুন|Slamming the weights~ওজন ধপ করে ফেলা
hip-adduction|Hip adduction machine|হিপ অ্যাডাকশন মেশিন|LEGS|MACHINE|Squeeze knees together~হাঁটু একসাথে চাপুন;Slow return~ধীরে ফেরা|Too wide a start~শুরুতে বেশি ফাঁক
glute-bridge-bar|Barbell glute bridge|বারবেল গ্লুট ব্রিজ|GLUTES|BARBELL|Pad the bar~বারে প্যাড দিন;Squeeze at the top~উপরে চাপুন|Pushing with the toes~আঙুল দিয়ে ঠেলা
cable-kickback|Cable kickback|কেবল কিকব্যাক|GLUTES|CABLE|Slight forward lean~সামান্য সামনে ঝোঁকা;Kick back, not up~পেছনে, উপরে নয়|Arching the back~পিঠ বাঁকানো
kettlebell-swing|Kettlebell swing|কেটলবেল সুইং|GLUTES|KETTLEBELL|Hinge, then snap the hips~ঝুঁকে কোমর দ্রুত সামনে;Bell to chest height~বেল বুকের উচ্চতায়|Squatting the swing~সুইংয়ে স্কোয়াট করা
single-leg-rdl|Single-leg Romanian deadlift|এক পায়ে রোমানিয়ান ডেডলিফট|GLUTES|DUMBBELL|Hips square~কোমর সমান;Reach the back leg long~পেছনের পা লম্বা করুন|Twisting the hips open~কোমর খুলে ঘোরানো
nordic-curl|Nordic curl (assisted)|নরডিক কার্ল (সহায়তায়)|LEGS|BODYWEIGHT|Lower as slowly as you can~যত ধীরে পারেন নামুন;Catch with your hands~হাতে ভর নিন|Bending at the hips~কোমর ভাঁজ করা
db-lunge-reverse|Dumbbell reverse lunge|ডাম্বেল রিভার্স লাঞ্জ|LEGS|DUMBBELL|Step back long~লম্বা কদমে পেছনে;Front shin upright~সামনের পা সোজা|Leaning forward~সামনে ঝোঁকা
arnold-press|Arnold press|আর্নল্ড প্রেস|SHOULDERS|DUMBBELL|Rotate palms as you press~ঠেলার সময় তালু ঘোরান;Control the descent~নামার সময় নিয়ন্ত্রণ|Arching the back~পিঠ বাঁকানো
machine-shoulder-press|Shoulder press machine|শোল্ডার প্রেস মেশিন|SHOULDERS|MACHINE|Handles at shoulder height~হাতল কাঁধের সমান;Press without locking~লক না করে ঠেলুন|Shrugging~কাঁধ ঝাঁকানো
cable-lateral|Cable lateral raise|কেবল ল্যাটারাল রেইজ|SHOULDERS|CABLE|Raise to shoulder height~কাঁধের সমান তুলুন;Slow on the way down~নামার সময় ধীরে|Swinging~দোলানো
rear-delt-fly|Rear delt fly machine|রিয়ার ডেল্ট ফ্লাই মেশিন|SHOULDERS|MACHINE|Lead with the elbows~কনুই আগে;Pause at the back~পেছনে থামুন|Using the traps~ঘাড়ের পেশি ব্যবহার
upright-row-cable|Cable upright row|কেবল আপরাইট রো|SHOULDERS|CABLE|Pull to the lower chest~বুকের নিচ পর্যন্ত টানুন;Elbows lead~কনুই আগে|Pulling too high~বেশি উঁচুতে টানা
front-raise-plate|Plate front raise|প্লেট ফ্রন্ট রেইজ|SHOULDERS|PLATE|Raise to eye level~চোখের সমান তুলুন;Keep the core tight~পেট শক্ত|Leaning back~পেছনে হেলা
db-rear-fly|Bent-over dumbbell rear fly|ঝুঁকে ডাম্বেল রিয়ার ফ্লাই|SHOULDERS|DUMBBELL|Flat back~পিঠ সমান;Small weights~হালকা ওজন|Heavy swinging~ভারী দোলানো
external-rotation|Cable external rotation|কেবল এক্সটার্নাল রোটেশন|SHOULDERS|CABLE|Elbow at your side~কনুই পাশে;Turn the forearm out~কবজি বাইরে ঘোরান|Moving the elbow~কনুই সরানো
preacher-curl|Preacher curl|প্রিচার কার্ল|ARMS|BARBELL|Arms flat on the pad~হাত প্যাডে সমান;Do not fully lock at the bottom~নিচে পুরো লক করবেন না|Lifting the elbows~কনুই তোলা
ez-bar-curl|EZ-bar curl|ইজেড-বার কার্ল|ARMS|BARBELL|Elbows fixed~কনুই স্থির;Squeeze at the top~উপরে চাপুন|Leaning back~পেছনে হেলা
cable-curl|Cable curl|কেবল কার্ল|ARMS|CABLE|Stand close to the cable~কেবলের কাছে দাঁড়ান;Control the return~ফেরার সময় নিয়ন্ত্রণ|Moving the shoulders~কাঁধ নাড়ানো
concentration-curl|Concentration curl|কনসেন্ট্রেশন কার্ল|ARMS|DUMBBELL|Elbow on the inner thigh~কনুই উরুর ভেতরে;Slow reps~ধীর রেপ|Rushing~তাড়াহুড়া
incline-db-curl|Incline dumbbell curl|ইনক্লাইন ডাম্বেল কার্ল|ARMS|DUMBBELL|Arms hang straight~হাত সোজা ঝুলবে;Full stretch~পুরো টান|Lifting the shoulders~কাঁধ তোলা
overhead-tricep|Overhead triceps extension|ওভারহেড ট্রাইসেপ এক্সটেনশন|ARMS|DUMBBELL|Elbows point up~কনুই উপরের দিকে;Lower behind the head~মাথার পেছনে নামান|Flaring elbows~কনুই ছড়ানো
close-grip-bench|Close-grip bench press|ক্লোজ-গ্রিপ বেঞ্চ প্রেস|ARMS|BARBELL|Hands shoulder-width~হাত কাঁধের সমান;Elbows tucked~কনুই শরীরের কাছে|Grip too narrow~খুব কাছাকাছি গ্রিপ
tricep-kickback|Triceps kickback|ট্রাইসেপ কিকব্যাক|ARMS|DUMBBELL|Upper arm still~বাহু স্থির;Straighten fully~পুরো সোজা করুন|Swinging the weight~ওজন দোলানো
rope-pushdown|Rope triceps pushdown|রোপ ট্রাইসেপ পুশডাউন|ARMS|CABLE|Split the rope at the bottom~নিচে দড়ি দুই দিকে ছড়ান;Elbows pinned~কনুই স্থির|Using body weight~শরীরের ভার ব্যবহার
bench-dip|Bench dip|বেঞ্চ ডিপ|ARMS|BODYWEIGHT|Hips close to the bench~কোমর বেঞ্চের কাছে;Lower to 90 degrees~৯০ ডিগ্রি পর্যন্ত নামুন|Going too deep~বেশি নিচে নামা
wrist-curl|Wrist curl|রিস্ট কার্ল|ARMS|DUMBBELL|Forearms on the thighs~বাহু উরুর উপর;Small, slow reps~ছোট ধীর রেপ|Heavy weight~ভারী ওজন
farmer-walk|Farmer’s walk|ফার্মার্স ওয়াক|ARMS|DUMBBELL|Stand tall~সোজা দাঁড়ান;Short quick steps~ছোট দ্রুত কদম|Leaning to one side~এক পাশে হেলা
dead-hang|Dead hang|ডেড হ্যাং|ARMS|BODYWEIGHT|Relax the shoulders a little~কাঁধ সামান্য ঢিলা;Grip hard~শক্ত করে ধরুন|Holding the breath~শ্বাস আটকানো
ab-wheel|Ab wheel rollout|অ্যাব হুইল রোলআউট|CORE|EQUIPMENT|Start on the knees~হাঁটু থেকে শুরু;Keep the ribs down~পাঁজর নিচে রাখুন|Sagging the lower back~পিঠের নিচ ঝুলে পড়া
decline-crunch|Decline crunch|ডিক্লাইন ক্রাঞ্চ|CORE|BODYWEIGHT|Curl up slowly~ধীরে গুটিয়ে উঠুন;Hands by the ears~হাত কানের পাশে|Pulling on the neck~ঘাড় টানা
russian-twist-plate|Weighted Russian twist|ওজনসহ রাশিয়ান টুইস্ট|CORE|PLATE|Rotate the ribs~পাঁজর ঘোরান;Feet down if needed~দরকার হলে পা নিচে|Only moving the arms~শুধু হাত নাড়ানো
side-plank-gym|Side plank|সাইড প্ল্যাংক|CORE|BODYWEIGHT|Elbow under shoulder~কনুই কাঁধের নিচে;Hips high~কোমর উঁচু|Hips dropping~কোমর ঝুলে পড়া
leg-raise-bench|Lying leg raise|লাইং লেগ রেইজ|CORE|BODYWEIGHT|Lower back pressed down~পিঠের নিচ চাপা;Lower slowly~ধীরে নামান|Arching the back~পিঠ বাঁকানো
woodchop|Cable woodchop|কেবল উডচপ|CORE|CABLE|Rotate from the hips and chest~কোমর ও বুক থেকে ঘোরান;Arms stay long~হাত লম্বা|Bending the arms~হাত ভাঁজ করা
farmer-carry-single|Suitcase carry|স্যুটকেস ক্যারি|CORE|DUMBBELL|Weight in one hand~এক হাতে ওজন;Stay upright~সোজা থাকুন|Leaning to the weight~ওজনের দিকে হেলা
dead-bug-gym|Dead bug|ডেড বাগ|CORE|BODYWEIGHT|Back flat on the floor~পিঠ মেঝেতে সমান;Opposite arm and leg~বিপরীত হাত-পা|Rushing~তাড়াহুড়া
mountain-climber-gym|Mountain climber|মাউন্টেন ক্লাইম্বার|CORE|BODYWEIGHT|Hands under shoulders~হাত কাঁধের নিচে;Drive the knees~হাঁটু সামনে আনুন|Hips bouncing~কোমর লাফানো
stairmaster|Stair climber|স্টেয়ার ক্লাইম্বার|CARDIO|MACHINE|Stand tall~সোজা দাঁড়ান;Light hands on rails~রেলিংয়ে হালকা হাত|Leaning on the rails~রেলিংয়ে ভর দেওয়া
treadmill-run|Treadmill run|ট্রেডমিলে দৌড়|CARDIO|MACHINE|Start slow~ধীরে শুরু;Use the safety clip~সেফটি ক্লিপ লাগান|Holding the rails while running~দৌড়ের সময় রেলিং ধরা
assault-bike|Air bike|এয়ার বাইক|CARDIO|MACHINE|Push and pull with arms and legs~হাত-পা দিয়ে ঠেলুন ও টানুন;Short bursts~ছোট ঝটকা|Going all out too long~বেশিক্ষণ পুরো জোরে
ski-erg|Ski erg|স্কি আর্গ|CARDIO|MACHINE|Hinge and pull down~ঝুঁকে নিচে টানুন;Use the hips~কোমর ব্যবহার করুন|Only using the arms~শুধু হাত ব্যবহার
battle-rope|Battle ropes|ব্যাটল রোপ|CARDIO|EQUIPMENT|Soft knees~হাঁটু নরম;Fast small waves~দ্রুত ছোট ঢেউ|Standing too upright and stiff~বেশি সোজা ও শক্ত
jump-rope-gym|Jump rope|জাম্প রোপ|CARDIO|EQUIPMENT|Turn from the wrists~কবজি দিয়ে ঘোরান;Small jumps~ছোট লাফ|Jumping too high~বেশি উঁচু লাফ
box-jump|Box jump|বক্স জাম্প|LEGS|EQUIPMENT|Land softly on the whole foot~পুরো পায়ে আলতো নামুন;Step down, do not jump down~লাফিয়ে নয়, নেমে আসুন|Box too high~বাক্স খুব উঁচু
sled-push|Sled push|স্লেড পুশ|LEGS|EQUIPMENT|Lean in with a flat back~পিঠ সমান রেখে ঝুঁকুন;Drive with the legs~পা দিয়ে ঠেলুন|Upright posture~সোজা হয়ে দাঁড়ানো
medicine-ball-slam|Medicine ball slam|মেডিসিন বল স্ল্যাম|CORE|EQUIPMENT|Reach tall, then slam down~উঁচুতে তুলে নিচে আছড়ান;Bend the knees~হাঁটু ভাঁজ করুন|Rounding the back~পিঠ গোল করা
wall-ball|Wall ball|ওয়াল বল|LEGS|EQUIPMENT|Squat, then throw to the target~স্কোয়াট, তারপর লক্ষ্যে ছুড়ুন;Catch into the next squat~ধরে পরের স্কোয়াটে যান|Throwing with arms only~শুধু হাতে ছোড়া
kb-goblet-squat|Kettlebell goblet squat|কেটলবেল গবলেট স্কোয়াট|LEGS|KETTLEBELL|Bell at the chest~বেল বুকে;Elbows inside the knees~কনুই হাঁটুর ভেতরে|Heels lifting~গোড়ালি ওঠা
kb-press|Kettlebell press|কেটলবেল প্রেস|SHOULDERS|KETTLEBELL|Bell rests on the forearm~বেল বাহুর উপর;Press straight up~সোজা উপরে|Leaning away~দূরে হেলা
kb-row|Kettlebell row|কেটলবেল রো|BACK|KETTLEBELL|Flat back~পিঠ সমান;Pull to the hip~কোমরের দিকে টানুন|Twisting~মোচড়ানো
kb-deadlift|Kettlebell deadlift|কেটলবেল ডেডলিফট|LEGS|KETTLEBELL|Bell between the feet~বেল দুই পায়ের মাঝে;Hinge, chest up~ঝুঁকুন, বুক উঁচু|Squatting the lift~তোলার সময় স্কোয়াট
band-pull-apart|Band pull-apart|ব্যান্ড পুল-অ্যাপার্ট|SHOULDERS|BAND|Arms straight at chest height~হাত বুকের সমান সোজা;Pull the band to the chest~ব্যান্ড বুক পর্যন্ত টানুন|Shrugging~কাঁধ ঝাঁকানো
band-squat|Band squat|ব্যান্ড স্কোয়াট|LEGS|BAND|Band above the knees~হাঁটুর উপরে ব্যান্ড;Push knees out~হাঁটু বাইরে ঠেলুন|Knees caving~হাঁটু ভেতরে ঢোকা
band-row|Band row|ব্যান্ড রো|BACK|BAND|Anchor at chest height~বুকের উচ্চতায় বাঁধুন;Squeeze the shoulder blades~কাঁধের হাড় চাপুন|Leaning back~পেছনে হেলা
band-chest-press|Band chest press|ব্যান্ড চেস্ট প্রেস|CHEST|BAND|Band behind the back~পিঠের পেছনে ব্যান্ড;Press straight out~সোজা সামনে ঠেলুন|Letting the band snap back~ব্যান্ড ঝট করে ফিরতে দেওয়া
foam-roll|Foam rolling|ফোম রোলিং|RECOVERY|EQUIPMENT|Roll slowly~ধীরে রোল করুন;Pause on tight spots~টানটান জায়গায় থামুন|Rolling over joints or the lower back~গিঁট বা পিঠের নিচে রোল করা
gym-stretch-cooldown|Cool-down stretch|কুল-ডাউন স্ট্রেচ|RECOVERY|BODYWEIGHT|Hold each stretch 30 seconds~প্রতিটি স্ট্রেচ ৩০ সেকেন্ড;Breathe slowly~ধীরে শ্বাস নিন|Bouncing in a stretch~স্ট্রেচে লাফানো
`;
type Txt = [string, string];
const ts = (s: string) => s.split(';').filter(Boolean).map((x) => { const [en, bn] = x.split('~'); return l(en, bn ?? en); });
export const moreGym = RAW.trim().split('\n').map((line) => {
  const [slug, en, bn, muscleGroup, equipment, cues, mistakes] = line.split('|');
  return { slug, name: l(en, bn), muscleGroup, equipment, cues: ts(cues), mistakes: ts(mistakes) };
});
export type { Txt };
