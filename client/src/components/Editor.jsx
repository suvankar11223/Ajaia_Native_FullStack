import { useEffect } from 'react';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Placeholder from '@tiptap/extension-placeholder';
import {
  Bold,
  Code,
  Italic,
  List,
  ListOrdered,
  Quote,
  Redo2,
  Undo2,
  Underline as UnderlineIcon,
} from 'lucide-react';

const extensions = [
  StarterKit,
  Underline,
  Placeholder.configure({ placeholder: 'Start writing…' }),
];

function ToolbarButton({ label, active, disabled = false, onClick, children, className = '' }) {
  return (
    <button
      type="button"
      className={`toolbar-button${className ? ` ${className}` : ''}`}
      aria-label={label}
      aria-pressed={typeof active === 'boolean' ? active : undefined}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function Divider() {
  return <span className="toolbar-divider" aria-hidden="true" />;
}

export default function Editor({ content, onChange, meta, onEditorReady }) {
  const editor = useEditor({
    extensions,
    content,
    onUpdate: ({ editor: currentEditor }) => onChange(currentEditor.getHTML()),
    onCreate: ({ editor: currentEditor }) => onEditorReady?.(currentEditor),
  });

  const active = useEditorState({
    editor,
    selector: ({ editor: currentEditor }) => currentEditor ? ({
      bold: currentEditor.isActive('bold'),
      italic: currentEditor.isActive('italic'),
      underline: currentEditor.isActive('underline'),
      heading1: currentEditor.isActive('heading', { level: 1 }),
      heading2: currentEditor.isActive('heading', { level: 2 }),
      bulletList: currentEditor.isActive('bulletList'),
      orderedList: currentEditor.isActive('orderedList'),
      blockquote: currentEditor.isActive('blockquote'),
      code: currentEditor.isActive('code'),
      canUndo: currentEditor.can().chain().undo().run(),
      canRedo: currentEditor.can().chain().redo().run(),
    }) : null,
  });

  useEffect(() => {
    if (editor && content !== editor.getHTML()) {
      editor.commands.setContent(content, { emitUpdate: false });
    }
  }, [editor, content]);

  function moveToolbarFocus(event) {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    const buttons = [...event.currentTarget.querySelectorAll('button:not(:disabled)')];
    const index = buttons.indexOf(document.activeElement);
    if (index < 0) return;
    event.preventDefault();
    const direction = event.key === 'ArrowRight' ? 1 : -1;
    buttons[(index + direction + buttons.length) % buttons.length]?.focus();
  }

  return (
    <>
      <div className="editor-toolbar" role="toolbar" aria-label="Formatting" onKeyDown={moveToolbarFocus}>
        <div className="toolbar-group" role="group" aria-label="History">
          <ToolbarButton label="Undo" disabled={!active?.canUndo} onClick={() => editor?.chain().focus().undo().run()}>
            <Undo2 size={18} aria-hidden="true" />
          </ToolbarButton>
          <ToolbarButton label="Redo" disabled={!active?.canRedo} onClick={() => editor?.chain().focus().redo().run()}>
            <Redo2 size={18} aria-hidden="true" />
          </ToolbarButton>
        </div>
        <Divider />
        <div className="toolbar-group" role="group" aria-label="Text style">
          <ToolbarButton label="Bold" active={active?.bold} onClick={() => editor?.chain().focus().toggleBold().run()}>
            <Bold size={18} aria-hidden="true" />
          </ToolbarButton>
          <ToolbarButton label="Italic" active={active?.italic} onClick={() => editor?.chain().focus().toggleItalic().run()}>
            <Italic size={18} aria-hidden="true" />
          </ToolbarButton>
          <ToolbarButton label="Underline" active={active?.underline} onClick={() => editor?.chain().focus().toggleUnderline().run()}>
            <UnderlineIcon size={18} aria-hidden="true" />
          </ToolbarButton>
        </div>
        <Divider />
        <div className="toolbar-group" role="group" aria-label="Headings">
          <ToolbarButton label="Heading 1" className="text-tool" active={active?.heading1} onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()}>
            H1
          </ToolbarButton>
          <ToolbarButton label="Heading 2" className="text-tool" active={active?.heading2} onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}>
            H2
          </ToolbarButton>
        </div>
        <Divider />
        <div className="toolbar-group" role="group" aria-label="Blocks">
          <ToolbarButton label="Bulleted list" active={active?.bulletList} onClick={() => editor?.chain().focus().toggleBulletList().run()}>
            <List size={18} aria-hidden="true" />
          </ToolbarButton>
          <ToolbarButton label="Numbered list" active={active?.orderedList} onClick={() => editor?.chain().focus().toggleOrderedList().run()}>
            <ListOrdered size={18} aria-hidden="true" />
          </ToolbarButton>
          <ToolbarButton label="Quote" active={active?.blockquote} onClick={() => editor?.chain().focus().toggleBlockquote().run()}>
            <Quote size={18} aria-hidden="true" />
          </ToolbarButton>
          <ToolbarButton label="Inline code" active={active?.code} onClick={() => editor?.chain().focus().toggleCode().run()}>
            <Code size={18} aria-hidden="true" />
          </ToolbarButton>
        </div>
      </div>
      <div className="editor-content-column">
        <p className="document-meta">{meta}</p>
        <EditorContent editor={editor} />
      </div>
    </>
  );
}
