export function EmptyState({title,description}:{title:string;description?:string}){return <div className="p-empty"><strong>{title}</strong>{description&&<p>{description}</p>}</div>;}
