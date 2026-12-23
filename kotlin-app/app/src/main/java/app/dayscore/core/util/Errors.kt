package app.dayscore.core.util

import app.dayscore.core.net.ApiError

private val bnErrors = mapOf(
    "Email or password is not right" to "ইমেইল বা পাসওয়ার্ড ঠিক নয়।",
    "This email already has an account" to "এই ইমেইলে আগেই অ্যাকাউন্ট আছে। সাইন ইন করুন।",
    "No account with this email" to "এই ইমেইলে কোনো অ্যাকাউন্ট নেই।",
    "Please enter a valid email" to "সঠিক ইমেইল লিখুন।",
    "Please enter the email of your account" to "আপনার অ্যাকাউন্টের ইমেইল লিখুন।",
    "Please enter a valid mobile number" to "সঠিক মোবাইল নম্বর লিখুন।",
    "Password needs at least 8 characters" to "পাসওয়ার্ড অন্তত ৮ অক্ষরের হতে হবে।",
    "Enter the 6 digit code" to "৬ সংখ্যার কোডটি লিখুন।",
    "That code is not right" to "কোডটি ঠিক নয়।",
    "That code did not work" to "কোডটি কাজ করেনি।",
    "This code is not valid" to "কোডটি ঠিক নয়।",
    "This code has expired. Ask for a new one." to "কোডের সময় শেষ। নতুন কোড নিন।",
    "Too many codes. Please try again in an hour." to "অনেকবার কোড চাওয়া হয়েছে। এক ঘণ্টা পর আবার চেষ্টা করুন।",
    "Could not send the code just now. Please try again." to "এখন কোড পাঠানো যায়নি। আবার চেষ্টা করুন।",
    "Could not send the email just now. Please try again." to "এখন ইমেইল পাঠানো যায়নি। আবার চেষ্টা করুন।",
    "Google sign-in could not be checked. Please try again." to "গুগল সাইন ইন যাচাই করা যায়নি। আবার চেষ্টা করুন।",
    "Google sign-in did not finish. Please try again." to "গুগল সাইন ইন শেষ হয়নি। আবার চেষ্টা করুন।",
    "Google sign-in is not set up yet" to "গুগল সাইন ইন এখনো চালু হয়নি।",
    "This account is paused. Please contact support." to "এই অ্যাকাউন্ট আপাতত বন্ধ। আমাদের জানান।",
    "Please sign in again" to "আবার সাইন ইন করুন।",
    "You are not in a family yet" to "আপনি এখনো কোনো পরিবারে নেই।",
    "No family has that code" to "এই কোডে কোনো পরিবার নেই।",
    "Already in the family" to "আগেই পরিবারে আছেন।",
    "You are already in a family. Leave it first to start a new one." to "আপনি আগেই একটি পরিবারে আছেন। নতুন করতে আগে সেটি ছাড়ুন।",
    "You are already in a family. One person belongs to one family." to "আপনি আগেই একটি পরিবারে আছেন। একজন একটি পরিবারেই থাকতে পারেন।",
    "No freeze days left this month" to "এ মাসে আর বিরতির দিন বাকি নেই।",
    "Not ticked yet" to "এখনো টিক দেওয়া হয়নি।",
    "Enter an amount" to "টাকার পরিমাণ লিখুন।",
    "Enter the amount" to "টাকার পরিমাণ লিখুন।",
    "Check the weight" to "ওজনটি আবার দেখুন।",
    "Enter the weight in kg" to "ওজন কেজিতে লিখুন।",
    "Enter at least one measurement" to "অন্তত একটি মাপ লিখুন।",
    "Enter both blood pressure numbers" to "রক্তচাপের দুটি সংখ্যাই লিখুন।",
    "Enter the transaction ID" to "ট্রানজেকশন আইডি লিখুন।",
    "Pick the date" to "তারিখ বেছে নিন।",
    "Pick a date in the past year" to "গত এক বছরের মধ্যে তারিখ দিন।",
    "Birth date must be today or earlier" to "জন্মতারিখ আজ বা তার আগের হতে হবে।",
    "Last period date must be today or earlier" to "শেষ মাসিকের তারিখ আজ বা তার আগের হতে হবে।",
    "Give the first day of your last period or your due date" to "শেষ মাসিকের প্রথম দিন বা প্রসবের সম্ভাব্য তারিখ দিন।",
    "That date does not fit a pregnancy now" to "এই তারিখ এখনকার গর্ভাবস্থার সঙ্গে মেলে না।",
    "Pregnancy mode is for women aged 15 to 50" to "গর্ভাবস্থার যত্ন ১৫ থেকে ৫০ বছরের নারীদের জন্য।",
    "Cycle tracking is offered from the health profile for women aged 13 and over." to "মাসিকের হিসাব ১৩ বছর বা তার বেশি বয়সী নারীদের জন্য।",
    "Pick the equipment your gym has, so I can build the program" to "জিমে কী কী আছে বেছে নিন, তাহলে প্ল্যান বানাতে পারব।",
    "No other exercise fits this gym for these muscles" to "এই জিমে এই পেশির জন্য আর কোনো ব্যায়াম নেই।",
    "The tour ends before it starts" to "শেষের তারিখ শুরুর আগে হয়ে গেছে।",
    "A tour can be at most 30 days" to "একটি ভ্রমণ সর্বোচ্চ ৩০ দিনের হতে পারে।",
    "The photo is too big" to "ছবিটি অনেক বড়। ছোট একটি দিন।",
    "Only photos" to "শুধু ছবি দেওয়া যাবে।",
    "Write a name" to "একটি নাম লিখুন।",
    "Write something first" to "আগে কিছু লিখুন।",
)

/** The server speaks English; a Bangla reader gets the same message in Bangla, or a plain one by kind of error. */
fun userMessage(e: ApiError, lang: String): String? {
    val m = e.message
    if (lang == "en" || m == null || m.any { it in 'ঀ'..'৿' }) return m
    bnErrors[m.trim()]?.let { return it }
    return when (e.status) {
        401 -> "আবার সাইন ইন করুন।"
        403 -> "এই কাজের অনুমতি নেই।"
        404 -> "এটি আর পাওয়া যাচ্ছে না।"
        409 -> "এটি আগেই করা হয়েছে।"
        413 -> "ফাইলটি অনেক বড়।"
        429 -> "একটু বেশি দ্রুত হয়ে গেছে। কিছুক্ষণ পর আবার চেষ্টা করুন।"
        400, 422 -> "তথ্যটি ঠিক আছে কি না দেখে আবার চেষ্টা করুন।"
        else -> "কিছু একটা ভুল হয়েছে। আবার চেষ্টা করুন।"
    }
}
