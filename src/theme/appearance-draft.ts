import {computed,onBeforeUnmount,ref,shallowRef,watch} from 'vue';
import {colorRoles,emptyAppearance,fontPattern,readAppearance,type Appearance} from './appearance';
import {decodeLocalFont} from './local-font';

// The settings window owns the draft, including an optional in-flight local font.
// Changing categories destroys the form but must not commit or discard its values.
export function useAppearanceDraft(props:{
  state:{appearance:Appearance};
  onSaveFont?:(file:File|null)=>Promise<void>;
  onAppearance:(value:Appearance)=>void;
}) {
  const draft = ref(readAppearance(props.state.appearance));
  const selection = shallowRef<File|null>();
  const preview = shallowRef<FontFace>();
  const loading = ref(false), saving = ref(false), notice = ref('');
  let generation = 0;
  function clearSelection() {
   generation++;
   if(preview.value)document.fonts.delete(preview.value);
   preview.value=undefined;selection.value=undefined;loading.value=false;notice.value='';
  }
  let disposed=false;
  onBeforeUnmount(()=>{disposed=true;clearSelection()});
  async function selectFile(event: Event) {
   const input=event.currentTarget as HTMLInputElement;
   const file=input.files?.[0]; input.value='';
   if(!file)return;
   clearSelection();const ticket=generation;
   loading.value=true;
   try {
    const face=await decodeLocalFont(file,'SoftWet TTF Preview');
    if(ticket!==generation)return;
    document.fonts.add(face);preview.value=face;selection.value=file;
   } catch(error) {
    if(ticket===generation)notice.value=error instanceof Error?error.message:'无法预览字体。';
   } finally {if(ticket===generation)loading.value=false}
  }
  function cancelDraft(){clearSelection();draft.value=readAppearance(props.state.appearance)}
  async function applyDraft(reset=false) {
   const value=reset?emptyAppearance():readAppearance(draft.value);
   const file=reset?null:selection.value;
   saving.value=true;notice.value='';
   try {
    if(file!==undefined && props.onSaveFont)await props.onSaveFont(file);
    if(disposed)return;
    props.onAppearance(value);clearSelection();draft.value=value;
   } catch {notice.value='字体未保存。请检查本地存储空间和浏览器权限后重试。'}
   finally {saving.value=false}
  }
  watch(() => props.state.appearance, value => {draft.value = readAppearance(value)});
  const validatedFont = computed(() => draft.value.font.trim());
  const fontValid = computed(() => !validatedFont.value || fontPattern.test(validatedFont.value));
  const dirty = computed(() => selection.value!==undefined || validatedFont.value !== props.state.appearance?.font
   || colorRoles.some(role => draft.value.colors[role] !== props.state.appearance?.colors[role]));
  return {draft,selection,preview,loading,saving,notice,clearSelection,selectFile,
    cancelDraft,applyDraft,validatedFont,fontValid,dirty};
}
