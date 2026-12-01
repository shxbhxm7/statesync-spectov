import { useParams } from "react-router-dom";

export default function Editor() {
  const { id } = useParams();

  return <h1>Dashboard editor: {id}</h1>;
}
