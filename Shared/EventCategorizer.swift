//
//  EventCategorizer.swift
//  Shared (app + widget)
//
//  Sorts an event's name into a broad category on the phone, so analytics
//  can say what Sinced is used for without the name itself leaving the device.
//

import Foundation
import NaturalLanguage

enum EventCategorizer {
    struct Result {
        /// e.g. "substances", "habit_quit", "fitness"
        let category: String
        /// "quit" (stopping something), "build" (keeping something up) or "moment" (time since a one-off)
        let intent: String
        /// The name's language, if it can tell ("en", "hi", ...)
        let language: String?
    }

    static func categorize(_ title: String) -> Result {
        let text = padded(title)
        let category = (rules + russianRules).first { rule in rule.words.contains { text.contains($0) } }?.category ?? "other"
        return Result(category: category, intent: intent(of: text, category: category), language: language(of: title))
    }

    // MARK: Hard subjects

    /// A loss, a breakup or something as heavy. Sinced never asks for money
    /// next to one of these. English and Russian, like the categories; it
    /// would rather skip an ask than make a wrong one.
    static func isTender(_ title: String) -> Bool {
        if categorize(title).category == "grief" { return true }
        let text = padded(title)
        return (tenderWords + russianTenderWords).contains { text.contains($0) }
    }

    private static let tenderWords = [
        " lost dad", " lost mom", " lost mum", " we lost ", " he left", " she left", " they left", " last saw",
        " breakup", " break up", " broke up", " ex ", " divorc", " separat", " heartbr", " no contact",
        " miscarr", " stillb", " cancer", " chemo", " self harm", " selfharm", " suicid", " overdos", " abus",
    ]

    /// Beside the deaths in the "grief" category. " бросил" alone is left
    /// out: it's also how people say they quit smoking.
    private static let russianTenderWords = [
        " потеря", " утрат",
        // Breakups
        " расста", " разошлись", " разошелся", " разошлась", " развод", " развелся", " развелась", " развелись", " разрыв",
        " бывш", " он ушел", " она ушла", " муж ушел", " жена ушла", " ушел от ", " ушла от ",
        " он бросил", " она бросила", " меня бросил", " бросил меня", " бросила меня",
        " измена ", " измены ", " изменил мне", " изменила мне", " разбитое сердц", " разбитым сердц",
        " не общаюсь", " не общаемся", " не виделись", " последний раз виде", " не пишу ему", " не пишу ей",
        // As heavy
        " выкидыш", " замершая", " замершей", " мертворожд", " аборт", " онколог", " рак ", " рака ", " раком ", " химиотерап",
        " опухол", " метастаз", " ремисси", " селфхарм", " селф харм", " самоповрежд", " самоуб", " суицид",
        " резал себя", " резала себя", " режу себя", " не режусь", " передоз", " насили", " изнасил", " абьюз", " войн",
    ]

    /// Lowercase, punctuation as spaces, with a space at each end so whole words can be matched
    private static func padded(_ title: String) -> String {
        " " + title.precomposedStringWithCanonicalMapping.lowercased()
            .replacingOccurrences(of: "ё", with: "е")
            .replacingOccurrences(of: "[^\\p{L}\\p{N}' ]", with: " ", options: .regularExpression) + " "
    }

    // MARK: Categories, most specific first

    private static let rules: [(category: String, words: [String])] = [
        ("grief", [" passed away", " passed ", " died", " death", " funeral", " miss you", " rip ", " in memory", " lost my", " loss of"]),
        ("substances", [" smok", " cigar", " vap", " nicotine", " tobacco", " alcohol", " drink", " beer", " wine", " sober", " sobriety",
                        " weed", " cannabis", " marijuana", " porn", " gambl", " drug", " cocaine", " juul", " hookah", " booze"]),
        ("digital", [" social media", " instagram", " insta ", " tiktok", " twitter", " reddit", " youtube", " doomscroll", " scroll",
                     " phone", " screen time", " netflix", " gaming", " video game", " games", " facebook", " snapchat"]),
        ("food", [" sugar", " junk food", " fast food", " caffeine", " coffee", " soda", " coke ", " chocolate", " sweets", " meat",
                  " vegan", " vegetarian", " fasting", " diet", " takeout", " take out", " snack", " carbs"]),
        ("fitness", [" gym", " workout", " run", " ran ", " jog", " yoga", " swim", " cycl", " bike", " exercise", " pushup", " push up",
                     " pilates", " steps", " marathon", " lift", " sport", " football", " cricket", " tennis", " hike", " walk"]),
        ("mental_health", [" therapy", " therap", " meditat", " journal", " self harm", " selfharm", " cutting", " panic", " anxiety",
                           " depress", " mental", " mindful", " gratitude", " relapse"]),
        ("health", [" doctor", " dentist", " checkup", " check up", " medic", " surgery", " hospital", " blood", " vaccine", " period",
                    " pill", " sick", " injur", " teeth", " floss", " sleep", " skincare", " skin care", " eye test", " physio"]),
        ("relationships", [" breakup", " break up", " broke up", " ex ", " date", " dating", " anniversary", " married", " wedding",
                           " engaged", " girlfriend", " boyfriend", " wife", " husband", " partner", " kiss", " together", " met ",
                           " called mom", " called dad", " call mom", " call dad", " mom", " dad", " mum", " parents", " friend", " texted"]),
        ("pets_plants", [" pet", " dog", " cat ", " cats", " puppy", " kitten", " walked the dog", " vet", " plant", " garden",
                         " watered", " fish", " litter", " aquarium"]),
        ("home_chores", [" bedsheet", " sheets", " laundry", " clean", " vacuum", " dishes", " fridge", " trash", " filter", " mop",
                         " towels", " dust", " groceries", " bathroom", " toothbrush", " razor", " haircut", " hair cut", " nails", " shave"]),
        ("car_money", [" car ", " oil change", " service", " tyre", " tire", " petrol", " fuel", " insurance", " rent", " bill",
                       " paid", " salary", " saving", " debt", " loan", " spent", " shopping", " bought"]),
        ("work_study", [" job", " work", " office", " promotion", " quit my job", " fired", " interview", " project", " exam", " study",
                        " college", " school", " university", " class", " course", " learn", " practice", " coding", " guitar", " piano"]),
        ("life_moments", [" moved", " move", " born", " birthday", " graduat", " home", " city", " vacation", " holiday", " trip",
                          " travel", " flight", " baby", " house", " apartment", " started", " began", " first", " last time", " new "]),
        ("reading_learning", [" read", " book", " language", " duolingo"]),
    ]

    /// Mostly stems, since endings change with case and gender. Written with е
    /// for ё, as most people type it. In an order of their own: "не пью кофе"
    /// is about coffee, "не пью" about alcohol.
    private static let russianRules: [(category: String, words: [String])] = [
        ("grief", [" умер ", " умерла", " умерли", " умерш", " смерт", " погиб", " скончал", " не стало", " похорон", " поминк",
                   " кладбищ", " покойн", " из жизни", " в память", " светлой памяти", " усыпил", " скучаю", " тоскую",
                   " больше нет ", " нет с нами", " без мамы", " без папы", " без тебя", " без него", " без нее"]),
        ("health", [" пью воду", " пить воду"]),
        ("substances", [" курю", " курил", " курит", " курен", " сигарет", " никотин", " табак", " вейп", " айкос", " снюс", " кальян",
                        " алкогол", " трезв", " пиво", " пива ", " вино ", " водк", " запой", " бухл", " бухаю", " травк", " наркот",
                        " марихуан", " каннабис", " порн", " мастурб", " азартн", " казино", " ставки", " ставок"]),
        ("food", [" сахар", " сладк", " сладост", " шоколад", " конфет", " фастфуд", " фаст фуд", " кофе", " газировк", " кола ", " колы ",
                  " колу ", " чипс", " мясо", " мяса ", " веган", " вегетариан", " диет", " голодан", " мучн", " хлеб", " углевод",
                  " перекус", " питани"]),
        ("substances", [" пью", " пить ", " пил ", " пила ", " выпил", " выпив"]),
        ("digital", [" соцсет", " социальн", " инстаграм", " инста ", " тикток", " тик ток", " ютуб", " ютьюб", " телеграм", " твиттер",
                     " фейсбук", " вконтакте", " вк ", " рилс", " шортс", " телефон", " сериал", " нетфликс", " игры ", " играл",
                     " играю", " играть", " игр ", " дота ", " доту "]),
        ("fitness", [" спорт", " тренир", " трениров", " зал ", " качалк", " бег ", " бега", " пробеж", " йога", " йогу ", " йоги ",
                     " плава", " бассейн", " велосипед", " отжима", " планк", " пилатес", " марафон", " шагов", " футбол", " теннис",
                     " упражн", " зарядк", " растяжк", " гуля", " прогул"]),
        ("mental_health", [" терапи", " психолог", " психотерап", " психиатр", " медит", " дневник", " самоповрежд", " селфхарм",
                           " селф харм", " режу себя", " резал себя", " резала себя", " не режусь", " паник", " паническ", " тревог",
                           " тревож", " депресс", " благодарн", " срыв", " рпп "]),
        ("health", [" врач", " стоматолог", " зуб", " операци", " больниц", " кровь", " крови ", " прививк", " вакцин", " месячн",
                    " таблет", " лекарств", " болел", " болею", " заболел", " простуд", " перелом", " брекет", " линз", " сон ", " сна ",
                    " сплю", " спать ", " осмотр", " массаж"]),
        ("relationships", [" расста", " разошлись", " развод", " развелся", " развелась", " развелись", " бывш", " отношени",
                           " встречаемся", " познаком", " поцелу", " свидани", " свадьб", " годовщин", " замуж", " женат", " женил",
                           " поженил", " помолв", " девушк", " парень", " парнем", " парня ", " жена ", " жене ", " женой ", " муж ",
                           " мужем", " мужу ", " вместе", " мама ", " маме ", " маму ", " мамой", " папа ", " папе ", " папу ", " папой",
                           " родител", " друг ", " другом", " друзь", " подруг", " любовь", " люблю", " влюб", " секс"]),
        ("pets_plants", [" собак", " щен", " кот ", " кота ", " коту ", " кошк", " котен", " котик", " кошач", " лоток", " лотка",
                         " цветы", " цветок", " цветов", " полил", " полива", " растени", " аквариум", " рыбк", " ветеринар", " хомяк",
                         " попуга", " питом", " выгул"]),
        ("home_chores", [" постел", " белье", " стирк", " стирал", " постирал", " уборк", " убирал", " убрал", " пропылесос", " пылесос",
                         " посуд", " холодильник", " мусор", " фильтр", " полы ", " мыл ", " мыла ", " помыл", " полотенц", " щетк",
                         " бритв", " стриж", " подстриг", " маникюр", " ногти", " побрил", " ванн", " окна "]),
        ("car_money", [" машин", " масла ", " шины", " резин", " бензин", " страхов", " аренд", " квартплат", " зарплат", " коплю",
                       " копить", " долги", " долга ", " долгов ", " кредит", " ипотек", " потратил", " траты", " трат ", " покупк", " купил"]),
        ("work_study", [" работ", " офис", " уволил", " уволен", " повышени", " собеседован", " проект", " экзамен", " егэ ", " учеб",
                        " учусь", " школ", " универ", " институт", " колледж", " курс", " урок", " гитар", " пианино", " программир",
                        " практик", " армия", " армии", " армию", " дембел"]),
        ("life_moments", [" переех", " переезд", " родил", " рожден", " выпускн", " дом ", " дома ", " квартир", " город", " отпуск",
                          " каникул", " поездк", " путешеств", " полет", " ребен", " малыш", " дочь", " дочк", " сын", " беремен",
                          " начал", " перв", " последн", " новый", " новая", " новое", " новой", " новую", " жизн"]),
        ("reading_learning", [" чита", " прочит", " прочел", " книг", " язык", " английск", " дуолинго", " изуча"]),
    ]

    // MARK: Intent

    /// Things that happened to someone, even when put like something given up
    /// ("меня бросила девушка", "cancer free"): "I slipped" has no place there
    private static let neverQuit = [
        " cancer", " chemo", " miscarr", " stillb",
        " он бросил", " она бросила", " меня бросил", " бросил меня", " бросила меня", " не виделись",
        " рак ", " рака ", " раком ", " онколог", " химиотерап", " опухол", " метастаз", " ремисси",
        " выкидыш", " замершая", " замершей", " мертворожд",
    ]
    private static let russianQuitWords = [" не ", " нет ", " без ", " бросил", " бросаю", " бросить", " завязал", " перестал",
                                           " прекратил", " отказ", " хватит", " трезв", " срыв", " ни капли"]
    private static let russianBuildWords = [" каждый", " каждую", " каждое", " ежедневн", " привычк", " начал", " утром", " утрам",
                                            " утренн", " трениров", " спорт", " зал ", " бегаю", " медит", " дневник", " чита",
                                            " учу ", " учусь", " зарядк", " занима"]
    private static let quitWords = [" no ", " quit", " stop", " stopped", " without", " sober", " clean", " free", " off ",
                                    " haven't", " not ", " avoid", " give up", " gave up", " cut ", " abstain", " relapse", " since i "]
    private static let buildWords = [" daily", " every", " streak", " habit", " started", " start", " began", " keep", " practice",
                                     " routine", " morning", " workout", " gym", " meditat", " journal", " reading", " running"]

    private static func intent(of text: String, category: String) -> String {
        if category == "grief" || neverQuit.contains(where: text.contains) { return "moment" }
        if (quitWords + russianQuitWords).contains(where: text.contains) || category == "substances" { return "quit" }
        if (buildWords + russianBuildWords).contains(where: text.contains) || category == "fitness" { return "build" }
        return "moment"
    }

    private static func language(of title: String) -> String? {
        let recognizer = NLLanguageRecognizer()
        recognizer.processString(title)
        guard let (language, confidence) = recognizer.languageHypotheses(withMaximum: 1).first, confidence > 0.5 else { return nil }
        return language.rawValue
    }
}
