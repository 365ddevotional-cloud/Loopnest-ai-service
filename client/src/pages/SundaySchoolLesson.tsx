import { rememberReading } from "@/lib/continue-reading";
import { ReadingAudioAvailability } from "@/components/ReadingAudioAvailability";
import {useListeningStats} from "@/hooks/useListeningStats";
import {TodayLanguageListen} from "@/components/TodayLanguageListen";
import {ReadingLanguageNotice} from "@/components/ReadingLanguageNotice";
import {useEffect, useRef} from 'react';
import {PreparedAudioPlayer,PreparedScriptureCredit} from '@/components/PreparedAudioPlayer';
import { useI18n } from "@/hooks/useI18n";
import { ContentLanguageNotice } from "@/components/ContentLanguageNotice";
import { ScriptureLinks } from "@/components/ScriptureReading";
import { SongMiniCard } from "@/components/SongOfTheWeek";
import { ShopFeature } from "@/components/ShopFeature";
import { useQuery } from "@tanstack/react-query";
import { useParams, Link } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, ArrowLeft, Copy, BookOpen, MessageCircle, Target, ClipboardList, Calendar, GraduationCap, Volume2, WifiOff } from "lucide-react";
import { useAudioReader } from "@/hooks/useAudioReader";
import { format, parseISO } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import type { SundaySchoolLesson } from "@shared/schema";
import { Helmet } from "react-helmet-async";
import { getAllSundayLessons, getSundayLessonById } from "@/lib/offlineDb";
import { SundaySchoolDownloadButton } from "@/components/SundaySchoolDownloadButton";

const numberEmojis = ["1\uFE0F\u20E3", "2\uFE0F\u20E3", "3\uFE0F\u20E3", "4\uFE0F\u20E3", "5\uFE0F\u20E3", "6\uFE0F\u20E3", "7\uFE0F\u20E3", "8\uFE0F\u20E3", "9\uFE0F\u20E3"];

function formatLessonContent(content: string): string {
  let formatted = content;
  formatted = formatted.replace(/OUTLINE POINT (\d+):\s*/g, (_match, num) => {
    const idx = parseInt(num, 10) - 1;
    const emoji = idx < numberEmojis.length ? numberEmojis[idx] : `${num}.`;
    return `${emoji} `;
  });
  formatted = formatted.replace(/TEACHER EMPHASIS:/g, "\uD83D\uDDE3 Teacher Emphasis:");
  return formatted;
}

function formatLessonForCopy(lesson: SundaySchoolLesson): string {
  const lines: string[] = [];
  lines.push(`*SUNDAY SCHOOL LESSON*`);
  lines.push(``);
  lines.push(`*${lesson.title}*`);
  lines.push(`${format(parseISO(lesson.date), "MMMM d, yyyy")}`);
  lines.push(``);
  lines.push(`*Scripture:* ${lesson.scriptureReferences}`);
  lines.push(`"${lesson.scriptureText}"`);
  lines.push(``);
  lines.push(`*Lesson:*`);
  lines.push(formatLessonContent(lesson.lessonContent));
  lines.push(``);
  lines.push(`*Discussion Questions:*`);
  lesson.discussionQuestions.forEach((q, i) => lines.push(`${i + 1}. ${q}`));
  lines.push(``);
  lines.push(`*Prayer Focus:*`);
  lines.push(lesson.prayerFocus);
  lines.push(``);
  lines.push(`*Weekly Assignment:*`);
  lines.push(lesson.weeklyAssignment);
  lines.push(``);
  lines.push(`-- Shared from 365 Daily Devotional App`);
  return lines.join('\n');
}

export default function SundaySchoolLessonPage() {
  const params = useParams<{ id: string }>();
  const {t,lang}=useI18n();
  const demandListen=['yo','ha','ig','pcm'].includes(lang);
  const preparedRef=useRef<HTMLAudioElement>(null);
  const { toast } = useToast();
  const track = useListeningStats("school", params.id);
  const audio = useAudioReader();

  const { data: lesson, isLoading, error } = useQuery<SundaySchoolLesson>({
    queryKey: ["/api/sunday-school", params.id,lang],
    queryFn: async () => {
      const lessonId = parseInt(params.id || "0", 10);

      async function getFromIndexedDB(): Promise<SundaySchoolLesson | null> {
        try {
          const byId = await getSundayLessonById(lessonId);
          if (byId) return byId;
          const all = await getAllSundayLessons();
          const found = all.find((l: any) => String(l.id) === params.id);
          if (found) return found;
          if (all.length > 0) {
            const sorted = [...all].sort((a: any, b: any) => a.date.localeCompare(b.date));
            const index = ((lessonId % sorted.length) + sorted.length) % sorted.length;
            return sorted[index];
          }
        } catch {}
        return null;
      }

      if (!navigator.onLine) {
        const offline = await getFromIndexedDB();
        if (offline) return offline;
        throw new Error("offline_no_data");
      }

      try {
        const res = await fetch(`/api/sunday-school/${params.id}?lang=${encodeURIComponent(lang)}`, { credentials: "include" });
        if (!res.ok) {
          const offline = await getFromIndexedDB();
          if (offline) return offline;
          throw new Error("Failed to fetch lesson");
        }
        return res.json();
      } catch (e) {
        if (e instanceof Error && e.message === "offline_no_data") throw e;
        const offline = await getFromIndexedDB();
        if (offline) return offline;
        throw e;
      }
    },
    retry: (failureCount, error) => {
      if (error instanceof Error && error.message === "offline_no_data") return false;
      return failureCount < 2;
    },
  });

  useEffect(() => {
    if (lesson) rememberReading({kind: "school", id: lesson.id, label: lesson.title});
  }, [lesson]);

  const handleCopy = async () => {
    if (!lesson) return;
    const text = formatLessonForCopy(lesson);
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: t("ui_copied") });
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      toast({ title: t("ui_copied") });
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center min-h-[50vh]">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error || !lesson) {
    const isOfflineNoData =
      error instanceof Error && error.message === "offline_no_data";
    return (
      <div className="max-w-3xl mx-auto text-center py-12 space-y-4">
        {isOfflineNoData ? (
          <div className="flex flex-col items-center gap-3">
            <div className="bg-muted/50 p-4 rounded-full">
              <WifiOff className="w-8 h-8 text-muted-foreground" aria-hidden="true" />
            </div>
            <p
              className="text-muted-foreground max-w-sm leading-relaxed"
              data-testid="text-ss-offline-unavailable"
            >
              {t("ui_offlineLesson")}
            </p>
          </div>
        ) : (
          <p className="text-muted-foreground">{t("ui_lessonMissing")}</p>
        )}
        <Link href="/sunday-school">
          <Button variant="outline" className="gap-2">
            <ArrowLeft className="w-4 h-4" />
            {t("ui_back")} · {t("sundaySchool")}
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <>
      <Helmet>
        <title>{lesson.title} - Sunday School - 365 Daily Devotional</title>
        <meta name="description" content={`Sunday School lesson: ${lesson.title}. ${lesson.scriptureReferences}. Discussion questions, prayer focus, and weekly assignment included.`} />
        <meta property="og:title" content={`${lesson.title} - Sunday School`} />
        <meta property="og:description" content={`Sunday School lesson: ${lesson.title}. ${lesson.scriptureReferences}. Discussion questions, prayer focus, and weekly assignment included.`} />
        <meta property="og:type" content="article" />
      </Helmet>

      <div className="max-w-3xl mx-auto space-y-6">
        <div className="grid grid-cols-2 divide-x overflow-hidden rounded-xl border"><SongMiniCard compact /><ShopFeature compact /></div>
        <ReadingLanguageNotice/>
        {!(lesson as any)._translatedTo&&<ContentLanguageNotice />}
        <PreparedScriptureCredit source={lesson}/>
        <ReadingAudioAvailability requested={lang} available={(lesson as SundaySchoolLesson & {_translatedTo?: string})._translatedTo ?? "en"} />
        {!demandListen && <PreparedAudioPlayer ref={preparedRef} kind="school" onPlaying={()=>track((lesson as any)._translatedTo??'en')} source={lesson} language={(lesson as any)._translatedTo??'en'} onPlay={()=>audio.stop()}/>}
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <Link href="/sunday-school">
            <Button variant="ghost" className="gap-2" data-testid="button-back-sunday-school">
              <ArrowLeft className="w-4 h-4" />
              {t("ui_back")}
            </Button>
          </Link>
          <div className="flex items-center gap-2 flex-wrap">
            <SundaySchoolDownloadButton lesson={lesson} />
            {demandListen ? <TodayLanguageListen key={lesson.id+':'+lang} kind="school" source={lesson} language={lang} onPlay={()=>audio.stop()} onStarted={()=>track(lang)}/> : <Button
              onClick={() => {
                if (!lesson) return;
                if(preparedRef.current){audio.stop();void preparedRef.current.play().catch(()=>toast({title:"Tap the saved audio player to listen."}));return;}
                const language = (lesson as any)._translatedTo || 'en';
                const listenText = language !== 'en' ? [
                  lesson.title, lesson.scriptureText, lesson.lessonContent,
                  ...lesson.discussionQuestions, lesson.prayerFocus, lesson.weeklyAssignment,
                ].filter(Boolean).join("\n\n") : [
                  `${lesson.title}.`,
                  `Scripture: ${lesson.scriptureReferences}.`,
                  lesson.scriptureText + ".",
                  `Lesson Content:`,
                  lesson.lessonContent,
                  `Discussion Questions:`,
                  ...lesson.discussionQuestions.map((q, i) => `Question ${i + 1}: ${q}.`),
                  `Prayer Focus: ${lesson.prayerFocus}.`,
                  `Weekly Assignment: ${lesson.weeklyAssignment}.`,
                ].join(" ");
                audio.play(listenText, lesson.title, {language, onStarted:()=>track(language)});
              }}
              variant="outline"
              className="gap-2"
              data-testid="button-listen-lesson"
            >
              <Volume2 className="w-4 h-4" />
              {t("listen")}
            </Button>}
            <Button onClick={handleCopy} className="gap-2" data-testid="button-copy-lesson">
              <Copy className="w-4 h-4" />
              {t("ui_copyLesson")}
            </Button>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-2 text-muted-foreground text-base">
            <GraduationCap className="w-4 h-4" />
            <span>{t("sundaySchool")}</span>
          </div>
          <h1 className="font-serif text-3xl md:text-4xl font-bold text-foreground" data-testid="text-lesson-title">
            {lesson.title}
          </h1>
          <div className="flex items-center gap-3 flex-wrap">
            <Badge variant="outline" className="gap-1">
              <Calendar className="w-3 h-3" />
              {format(parseISO(lesson.date), "MMMM d, yyyy")}
            </Badge>
          </div>
        </div>

        <Card data-testid="card-scripture">
          <CardContent className="pt-6 space-y-3">
            <div className="flex items-center gap-2 text-primary font-semibold text-base uppercase tracking-wider">
              <BookOpen className="w-4 h-4" />
              {t("ui_scriptureReading")}
            </div>
            <p className="font-medium text-foreground">
              {lesson.scriptureReferences}
            </p>
            <blockquote className="border-l-4 border-primary/30 pl-4 italic text-foreground/85 leading-relaxed">
              {lesson.scriptureText}
            </blockquote>
            <ScriptureLinks text={`${lesson.scriptureReferences}; ${lesson.lessonContent}; ${lesson.discussionQuestions.join(" ")}`}/>
          </CardContent>
        </Card>

        <Card data-testid="card-lesson-content">
          <CardContent className="pt-6 space-y-3">
            <div className="flex items-center gap-2 text-primary font-semibold text-base uppercase tracking-wider">
              <BookOpen className="w-4 h-4" />
              {t("ui_lesson")}
            </div>
            <div className="whitespace-pre-wrap text-foreground/90 leading-relaxed">
              {formatLessonContent(lesson.lessonContent)}
            </div>
          </CardContent>
        </Card>

        <Card data-testid="card-discussion">
          <CardContent className="pt-6 space-y-3">
            <div className="flex items-center gap-2 text-primary font-semibold text-base uppercase tracking-wider">
              <MessageCircle className="w-4 h-4" />
              {t("ui_discussion")}
            </div>
            <ol className="space-y-3 list-decimal list-inside">
              {lesson.discussionQuestions.map((q, i) => (
                <li key={i} className="text-foreground/90 leading-relaxed">
                  {q}
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>

        <Card data-testid="card-prayer-focus">
          <CardContent className="pt-6 space-y-3">
            <div className="flex items-center gap-2 text-primary font-semibold text-base uppercase tracking-wider">
              <Target className="w-4 h-4" />
              {t("ui_prayerFocus")}
            </div>
            <p className="text-foreground/90 leading-relaxed italic">
              {lesson.prayerFocus}
            </p>
          </CardContent>
        </Card>

        <Card data-testid="card-assignment">
          <CardContent className="pt-6 space-y-3">
            <div className="flex items-center gap-2 text-primary font-semibold text-base uppercase tracking-wider">
              <ClipboardList className="w-4 h-4" />
              {t("ui_assignment")}
            </div>
            <p className="text-foreground/90 leading-relaxed">
              {lesson.weeklyAssignment}
            </p>
          </CardContent>
        </Card>

        <div className="flex justify-center pb-8">
          <Button onClick={handleCopy} className="gap-2" data-testid="button-copy-lesson-bottom">
            <Copy className="w-4 h-4" />
            {t("ui_copyLesson")}
          </Button>
        </div>
      </div>
    </>
  );
}

