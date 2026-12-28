import { CopyBox } from "@/components/CopyBox";
import { ImageCard } from "@/components/ImageCard";
import { LIMITS } from "@/lib/fit";
import type { Posts } from "@/lib/prompts/content";
import en from "@/messages/en.json";

export function PostsView({
  posts,
  day,
  title,
  heading = "h3",
}: {
  posts: Posts;
  day: string;
  title: string;
  heading?: "h2" | "h3";
}) {
  const Heading = heading;
  const SubHeading = heading === "h2" ? "h3" : "h4";
  const headingClass =
    heading === "h2"
      ? "text-xl font-bold tracking-tight text-foreground"
      : "text-lg font-bold tracking-tight text-foreground";
  const subHeadingClass =
    heading === "h2"
      ? "text-lg font-bold tracking-tight text-foreground"
      : "text-base font-bold text-foreground";

  return (
    <div className="flex flex-col gap-4">
      <Heading className={headingClass}>{title}</Heading>
      <CopyBox label={en.postX} text={posts.x_post} most={LIMITS.x_post} />
      {posts.x_thread.map((post, index) => (
        <CopyBox
          key={`${index}:${post}`}
          label={en.postThread
            .replace("{n}", String(index + 1))
            .replace("{total}", String(posts.x_thread.length))}
          text={post}
          most={LIMITS.x_thread}
        />
      ))}
      <CopyBox
        label={en.postThreads}
        text={posts.threads}
        most={LIMITS.threads}
      />
      <CopyBox
        label={en.postInstagram}
        text={posts.instagram_caption}
        most={LIMITS.instagram_caption}
      />
      <div className="flex flex-col gap-3 pt-1">
        <SubHeading className={subHeadingClass}>{en.imageTitle}</SubHeading>
        <ImageCard text={posts.image_text} day={day} />
        <CopyBox
          label={en.imageTitle}
          text={posts.image_text}
          most={LIMITS.image_text}
        />
      </div>
    </div>
  );
}
